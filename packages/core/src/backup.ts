// Backup files: the whole `BudgetData` as a JSON file the user exports and can import again.
// The phone is the only copy of the data, so this is how it survives a lost phone or a reinstall.
import type { BudgetData } from './budget';
import { daysBetween, type ISODate } from './dates';
import { DATA_VERSION, upgradeData } from './stored-data';

const FORMAT = 'daily-budget-backup';

type BackupFile = { format: typeof FORMAT; version: number; exportedAt: string; data: BudgetData };

export type ParsedBackup = { ok: true; data: BudgetData; exportedAt: string } | { ok: false; error: string };

/** The file's contents: the data plus a marker and version, so it can be recognised on import. */
export function serializeBackup(data: BudgetData, exportedAt: string): string {
  const file: BackupFile = { format: FORMAT, version: DATA_VERSION, exportedAt, data };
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
  if (typeof file.exportedAt !== 'string') return { ok: false, error: DAMAGED };
  // The file's version is the version of the data inside it (`DATA_VERSION` when it was made).
  const loaded = upgradeData(file.data, file.version);
  if (!loaded.ok) {
    return {
      ok: false,
      error:
        loaded.reason === 'newer'
          ? 'This backup was made by a newer version of the app. Update the app, then import it again.'
          : DAMAGED,
    };
  }
  return { ok: true, data: loaded.data, exportedAt: file.exportedAt };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Days without a backup after which one is due. */
export const BACKUP_DUE_AFTER_DAYS = 14;

/**
 * A backup is due when there is data to lose (an expense or a recurring item in any month) and
 * the last backup was `BACKUP_DUE_AFTER_DAYS` or more days ago, or there has never been one.
 */
export function isBackupDue(data: BudgetData, lastBackup: ISODate | null, today: ISODate): boolean {
  const hasData =
    data.expenses.length > 0 ||
    data.recurring.some((s) => s.incomes.length + s.fixedExpenses.length + s.variableExpenses.length > 0);
  if (!hasData) return false;
  return lastBackup === null || daysBetween(lastBackup, today) >= BACKUP_DUE_AFTER_DAYS;
}

/** The file name for saved data the app couldn't read, exported so it can be recovered. */
export function unreadableDataFileName(today: ISODate): string {
  return `daily-budget-unreadable-data-${today}.json`;
}
