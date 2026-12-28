// The saved form of `BudgetData`, shared by the phone's storage, backup files and the undo copies.
// Saved data outlives the code that wrote it (over-the-air updates, backup files, a rolled-back
// update), so every saved copy carries a version, and older versions are upgraded on load.
import type { BudgetData } from './budget';
import type { ISODate } from './dates';

type Obj = Record<string, unknown>;

/**
 * Upgrades from each data version to the next: `MIGRATIONS[n - 1]` turns version n data into
 * version n + 1. To change `BudgetData`'s shape, append one here (never edit or remove one) and
 * test it with data saved in the old shape. `DATA_VERSION` follows automatically.
 */
const MIGRATIONS: ((data: Obj) => Obj)[] = [];

/** The version of the data this code writes. */
export const DATA_VERSION = MIGRATIONS.length + 1;

export type LoadedData = { ok: true; data: BudgetData } | { ok: false; reason: 'damaged' | 'newer' };

/**
 * Brings data saved at `version` up to the current shape and checks it. Data from a newer
 * version is refused rather than guessed at: this code can't know what it means.
 */
export function upgradeData(data: unknown, version: unknown): LoadedData {
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { ok: false, reason: 'damaged' };
  if (version > DATA_VERSION) return { ok: false, reason: 'newer' };
  let current: unknown = data;
  try {
    for (let v = version; v < DATA_VERSION; v++) {
      if (!isObject(current)) return { ok: false, reason: 'damaged' };
      current = MIGRATIONS[v - 1](current);
    }
  } catch {
    return { ok: false, reason: 'damaged' };
  }
  return isBudgetData(current) ? { ok: true, data: current } : { ok: false, reason: 'damaged' };
}

/** The text saved on the phone: the data with its version. */
export function serializeData(data: BudgetData): string {
  return JSON.stringify({ version: DATA_VERSION, data });
}

/**
 * Reads text written by `serializeData`. Text from before versioning (a bare `BudgetData`) is
 * read as version 1.
 */
export function parseData(text: string): LoadedData {
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'damaged' };
  }
  if (!isObject(saved)) return { ok: false, reason: 'damaged' };
  if ('version' in saved) return upgradeData(saved.data, saved.version);
  return upgradeData(saved, 1);
}

function isObject(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const isISODate = (v: unknown): v is ISODate => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isAmount = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const isListOf = (v: unknown, item: (x: unknown) => boolean) => Array.isArray(v) && v.every(item);

const isLineItem = (v: unknown) => isObject(v) && typeof v.id === 'string' && isAmount(v.amount);

/** Checks the current shape closely enough that loading the data can't break the app. */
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
