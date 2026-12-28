// Backup files: the whole `BudgetData` as a JSON file the user exports and can import again.
// The phone is the only copy of the data, so this is how it survives a lost phone or a reinstall.
import type { BudgetData } from './budget';
import type { ISODate } from './dates';

const FORMAT = 'daily-budget-backup';
/** Bump when the backup's shape changes, and keep reading older versions. */
const VERSION = 1;

type BackupFile = { format: typeof FORMAT; version: number; exportedAt: string; data: BudgetData };

export type ParsedBackup = { ok: true; data: BudgetData; exportedAt: string } | { ok: false; error: string };

/** The file's contents: the data plus a marker and version, so it can be recognised on import. */
export function serializeBackup(data: BudgetData, exportedAt: string): string {
  const file: BackupFile = { format: FORMAT, version: VERSION, exportedAt, data };
  return JSON.stringify(file, null, 2);
}

export function backupFileName(today: ISODate): string {
  return `daily-budget-backup-${today}.json`;
}

/** What the import prompt shows about a backup. */
export function summarizeBackup(data: BudgetData): { expenseCount: number; latestExpenseDate: ISODate | null } {
  let latestExpenseDate: ISODate | null = null;
  for (const e of data.expenses) if (latestExpenseDate === null || e.date > latestExpenseDate) latestExpenseDate = e.date;
  return { expenseCount: data.expenses.length, latestExpenseDate };
}

const NOT_A_BACKUP = 'This is not a backup file from this app.';
const DAMAGED = 'This backup file is damaged and could not be read.';

/** Reads a backup file's text, checking it closely enough that importing it can't break the app. */
export function parseBackup(text: string): ParsedBackup {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, error: NOT_A_BACKUP };
  }
  if (!isObject(file) || file.format !== FORMAT) return { ok: false, error: NOT_A_BACKUP };
  if (typeof file.version !== 'number' || file.version > VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of the app. Update the app, then import it again.' };
  }
  if (typeof file.exportedAt !== 'string' || !isBudgetData(file.data)) return { ok: false, error: DAMAGED };
  return { ok: true, data: file.data, exportedAt: file.exportedAt };
}

type Obj = Record<string, unknown>;

function isObject(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const isISODate = (v: unknown): v is ISODate => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isAmount = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const isListOf = (v: unknown, item: (x: unknown) => boolean) => Array.isArray(v) && v.every(item);

const isLineItem = (v: unknown) => isObject(v) && typeof v.id === 'string' && isAmount(v.amount);

function isBudgetData(v: unknown): v is BudgetData {
  return (
    isObject(v) &&
    isISODate(v.startedOn) &&
    isListOf(
      v.recurring,
      (s) =>
        isObject(s) &&
        isISODate(s.from) &&
        isListOf(s.incomes, isLineItem) &&
        isListOf(s.fixedExpenses, isLineItem) &&
        isListOf(s.variableExpenses, isLineItem),
    ) &&
    isListOf(v.expenses, (e) => isObject(e) && typeof e.id === 'string' && isISODate(e.date) && isAmount(e.amount)) &&
    isListOf(v.goals, (g) => isObject(g) && typeof g.id === 'string') &&
    isListOf(v.shareHistory, (s) => isObject(s) && isISODate(s.from) && isObject(s.shares)) &&
    isListOf(v.celebratedMonths, isISODate) &&
    isListOf(v.celebratedGoals, (id) => typeof id === 'string')
  );
}
