import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import {
  addDays,
  addExpense,
  addGoal,
  addLineItem,
  type BudgetData,
  type BudgetSummary,
  computeBudget,
  emptyBudgetData,
  isBackupDue,
  type Expense,
  type ExpenseAssignment,
  type Goal,
  type LineItem,
  type LineItemKind,
  markGoalCelebrated,
  markMonthCelebrated,
  parseData,
  purchaseGoal,
  recurringFor,
  type RecurringLists,
  removeExpense,
  removeGoal,
  removeLineItem,
  serializeData,
  setExpenseAssignment,
  setGoalShare,
  setStartedOn,
  splitGoalsEvenly,
  todayISO,
  updateExpense,
  updateGoal,
  updateLineItem,
} from '@budget/core';
import { loadString, saveString } from '@/lib/storage';

/**
 * The user's data, saved by `serializeData`. Never change this key: a new data shape is a new
 * `DATA_VERSION` with a migration in core, so data saved by any earlier version keeps loading.
 */
const STORAGE_KEY = 'budget-data-v6';
/**
 * Saved data that couldn't be read (damaged, or written by a newer version, such as after an
 * update was rolled back), kept exactly as it was so it is never saved over.
 */
const UNREADABLE_KEY = 'budget-data-unreadable-v1';
/** The app date the last backup file was made. */
const LAST_BACKUP_KEY = 'last-backup-v1';
/** Developer tools only: days added to the real date. Ignored outside development builds. */
const DAY_OFFSET_KEY = 'dev-day-offset-v1';

export type { LineItemKind };

function loadData(): BudgetData {
  let raw: string | null = null;
  try {
    raw = loadString(STORAGE_KEY);
  } catch {
    // Storage itself failed: nothing was read, so there is nothing to keep aside.
  }
  if (!raw) return emptyBudgetData(todayISO());
  const loaded = parseData(raw);
  if (loaded.ok) return loaded.data;
  // Starting empty saves over STORAGE_KEY, so keep the unreadable copy first.
  saveString(UNREADABLE_KEY, raw);
  return emptyBudgetData(todayISO());
}

function loadDayOffset(): number {
  if (!__DEV__) return 0;
  const n = Number(loadString(DAY_OFFSET_KEY));
  return Number.isInteger(n) ? n : 0;
}

type BudgetContextValue = {
  data: BudgetData;
  summary: BudgetSummary;
  /** The current month's income, fixed and variable expenses (what the Budget tab edits). */
  recurring: RecurringLists;
  /** The app's current date: the real date, shifted by `dayOffset` in development. */
  today: string;
  /** The real calendar date. */
  realToday: string;
  /** Developer tools: days the app's date is moved from the real date (0 = real time). */
  dayOffset: number;
  setDayOffset: (offset: number) => void;
  /** The app date the last backup file was made, or null if there has never been one. */
  lastBackup: string | null;
  /** True when a backup is due (`isBackupDue`): shown on the Budget tab and its Backup card. */
  backupDue: boolean;
  /** Records that a backup file was just made. */
  markBackedUp: () => void;
  /** Saved data the app couldn't read at launch, kept as it was so it can be exported. */
  unreadableData: string | null;
  /** Deletes the kept unreadable data, once the user has exported it. */
  discardUnreadableData: () => void;
  /** Replaces all data: importing a backup file, and the developer tools' scenarios and backups. */
  replaceData: (data: BudgetData) => void;
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  updateExpense: (id: string, changes: Omit<Expense, 'id'>) => void;
  removeExpense: (id: string) => void;
  /** Makes an expense daily, assigned to a variable expense, or excluded. */
  setExpenseAssignment: (id: string, assignment: ExpenseAssignment) => void;
  /** Adds a recurring item from the current month on; earlier months don't have it. */
  addLineItem: (kind: LineItemKind, item: Omit<LineItem, 'id'>) => void;
  /**
   * Changes a recurring item's name or amount for the whole current month and later months
   * (keeping its id); earlier months keep the old values.
   */
  updateLineItem: (kind: LineItemKind, id: string, changes: Omit<LineItem, 'id'>) => void;
  /**
   * Removes a recurring item from the current month on; earlier months keep it. Removing a
   * variable expense turns this month's and later expenses assigned to it into daily expenses.
   */
  removeLineItem: (kind: LineItemKind, id: string) => void;
  /**
   * Sets the day tracking started (prorating its month). The Budget tab only offers dates in
   * the current month, up to today and no later than the earliest logged expense.
   */
  setStartedOn: (date: string) => void;
  /** Adds a goal and splits the goal half evenly across all active goals. */
  addGoal: (goal: Omit<Goal, 'id' | 'share' | 'createdOn'>) => void;
  updateGoal: (id: string, changes: Pick<Goal, 'name' | 'emoji' | 'target' | 'targetDate'>) => void;
  /**
   * Removes a goal from today on. Its money moves to the goals in `movedTo` (goal id → weight);
   * what they can't hold, or all of it when `movedTo` is empty, goes to investments. Earlier days
   * are unchanged. A bought goal's money was spent, so removing it moves nothing.
   */
  removeGoal: (id: string, movedTo?: Record<string, number>) => void;
  setGoalShare: (id: string, share: number) => void;
  splitGoalsEvenly: () => void;
  /** Marks a goal bought: it keeps what it has and stops receiving money. */
  purchaseGoal: (id: string) => void;
  markMonthCelebrated: (monthStart: string) => void;
  markGoalCelebrated: (goalId: string) => void;
};

const BudgetContext = createContext<BudgetContextValue | null>(null);

export function BudgetProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(loadData);
  const [realToday, setRealToday] = useState(todayISO);
  const [dayOffset, setDayOffsetState] = useState(loadDayOffset);
  const [lastBackup, setLastBackup] = useState(() => loadString(LAST_BACKUP_KEY) || null);
  // Read after `loadData`, which keeps unreadable data under this key.
  const [unreadableData, setUnreadableData] = useState(() => loadString(UNREADABLE_KEY) || null);
  const today = dayOffset === 0 ? realToday : addDays(realToday, dayOffset);

  useEffect(() => {
    saveString(STORAGE_KEY, serializeData(data));
  }, [data]);

  // Roll over to a new day when the app comes back to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setRealToday(todayISO());
    });
    const timer = setInterval(() => setRealToday(todayISO()), 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  /** Applies a core action (`packages/core/src/actions.ts`), which holds every data rule. */
  const apply = <A extends unknown[]>(action: (d: BudgetData, today: string, ...args: A) => BudgetData, ...args: A) =>
    setData((d) => action(d, today, ...args));

  const value: BudgetContextValue = {
    data,
    today,
    realToday,
    dayOffset,
    setDayOffset: (offset) => {
      if (!__DEV__) return;
      setDayOffsetState(offset);
      saveString(DAY_OFFSET_KEY, String(offset));
    },
    lastBackup,
    backupDue: isBackupDue(data, lastBackup, today),
    markBackedUp: () => {
      saveString(LAST_BACKUP_KEY, today);
      setLastBackup(today);
    },
    unreadableData,
    discardUnreadableData: () => {
      saveString(UNREADABLE_KEY, '');
      setUnreadableData(null);
    },
    replaceData: (next) => setData(next),
    summary: computeBudget(data, today),
    recurring: recurringFor(data, today),
    addExpense: (expense) => apply(addExpense, expense),
    updateExpense: (id, changes) => apply(updateExpense, id, changes),
    removeExpense: (id) => apply(removeExpense, id),
    setExpenseAssignment: (id, assignment) => apply(setExpenseAssignment, id, assignment),
    addLineItem: (kind, item) => apply(addLineItem, kind, item),
    updateLineItem: (kind, id, changes) => apply(updateLineItem, kind, id, changes),
    removeLineItem: (kind, id) => apply(removeLineItem, kind, id),
    setStartedOn: (date) => apply(setStartedOn, date),
    addGoal: (goal) => apply(addGoal, goal),
    updateGoal: (id, changes) => apply(updateGoal, id, changes),
    removeGoal: (id, movedTo) => apply(removeGoal, id, movedTo),
    setGoalShare: (id, share) => apply(setGoalShare, id, share),
    splitGoalsEvenly: () => apply(splitGoalsEvenly),
    purchaseGoal: (id) => apply(purchaseGoal, id),
    markGoalCelebrated: (goalId) => apply(markGoalCelebrated, goalId),
    markMonthCelebrated: (monthStart) => apply(markMonthCelebrated, monthStart),
  };

  return <BudgetContext value={value}>{children}</BudgetContext>;
}

export function useBudget(): BudgetContextValue {
  const ctx = use(BudgetContext);
  if (!ctx) throw new Error('useBudget must be used inside <BudgetProvider>');
  return ctx;
}
