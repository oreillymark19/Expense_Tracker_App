import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import {
  computeBudget,
  emptyBudgetData,
  isActiveGoal,
  newId,
  recurringFor,
  updateRecurring,
  type BudgetData,
  type BudgetSummary,
  type Expense,
  type ExpenseMode,
  type Goal,
  type LineItem,
  type RecurringLists,
} from '@/lib/budget';
import { addDays, todayISO } from '@/lib/dates';
import { evenShares, rescaleShares } from '@/lib/savings';
import { loadString, saveString } from '@/lib/storage';

/** Data saved by earlier formats (under older keys) is ignored; there is no migration. */
const STORAGE_KEY = 'budget-data-v5';
/** Developer tools only: days added to the real date. Ignored outside development builds. */
const DAY_OFFSET_KEY = 'dev-day-offset-v1';

export type LineItemKind = keyof RecurringLists;

function loadData(): BudgetData {
  try {
    const raw = loadString(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as BudgetData) : emptyBudgetData(todayISO());
  } catch {
    return emptyBudgetData(todayISO());
  }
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
  /** Developer tools: replaces all data (scenarios, backups). */
  replaceData: (data: BudgetData) => void;
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  updateExpense: (id: string, changes: Omit<Expense, 'id'>) => void;
  removeExpense: (id: string) => void;
  setExpenseMode: (id: string, mode: ExpenseMode) => void;
  /** Adds a recurring item from the current month on; earlier months don't have it. */
  addLineItem: (kind: LineItemKind, item: Omit<LineItem, 'id'>) => void;
  /**
   * Changes a recurring item's name or amount for the whole current month and later months
   * (keeping its id); earlier months keep the old values.
   */
  updateLineItem: (kind: LineItemKind, id: string, changes: Omit<LineItem, 'id'>) => void;
  /** Removes a recurring item from the current month on; earlier months keep it. */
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
  const today = dayOffset === 0 ? realToday : addDays(realToday, dayOffset);

  useEffect(() => {
    saveString(STORAGE_KEY, JSON.stringify(data));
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

  /**
   * The one update path for income, fixed and variable expenses: the change applies to the whole current
   * month and every later month, and earlier months keep their own lists (ADR-0001).
   */
  const updateLists = (change: (lists: RecurringLists) => RecurringLists) =>
    setData((d) => {
      const next = updateRecurring(d, today, change);
      // Setting up a budget from nothing starts tracking today, so the first month is prorated
      // to the days left in it rather than counting from whenever the app was first opened.
      const wasEmpty = !hasRecurring(recurringFor(d, today)) && d.expenses.length === 0;
      const setUp = wasEmpty && hasRecurring(recurringFor(next, today));
      return setUp ? { ...next, startedOn: today } : next;
    });

  /** Applies a goal change and records the resulting shares as taking effect today. */
  const updateGoals = (change: (d: BudgetData) => BudgetData) =>
    setData((d) => {
      const next = change(d);
      const snapshot = { from: today, shares: sharesById(next.goals) };
      const kept = next.shareHistory.filter((s) => s.from < today);
      return { ...next, shareHistory: [...kept, snapshot] };
    });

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
    replaceData: (next) => setData(next),
    summary: computeBudget(data, today),
    recurring: recurringFor(data, today),
    updateExpense: (id, changes) =>
      setData((d) => ({
        ...d,
        expenses: d.expenses.map((e) => (e.id === id ? { ...changes, id } : e)),
        startedOn: changes.date < d.startedOn ? changes.date : d.startedOn,
      })),
    addExpense: (expense) =>
      setData((d) => ({
        ...d,
        expenses: [...d.expenses, { ...expense, id: newId() }],
        // Backdated entries before the start date extend tracking back to that day.
        startedOn: expense.date < d.startedOn ? expense.date : d.startedOn,
      })),
    removeExpense: (id) =>
      setData((d) => ({ ...d, expenses: d.expenses.filter((e) => e.id !== id) })),
    setExpenseMode: (id, mode) =>
      setData((d) => ({
        ...d,
        expenses: d.expenses.map((e) =>
          e.id === id ? { ...e, excluded: mode === 'excluded', spread: mode === 'spread' } : e,
        ),
      })),
    addLineItem: (kind, item) =>
      updateLists((lists) => ({ ...lists, [kind]: [...lists[kind], { ...item, id: newId() }] })),
    updateLineItem: (kind, id, changes) =>
      updateLists((lists) => ({
        ...lists,
        [kind]: lists[kind].map((i) => (i.id === id ? { ...changes, id } : i)),
      })),
    removeLineItem: (kind, id) =>
      updateLists((lists) => ({ ...lists, [kind]: lists[kind].filter((i) => i.id !== id) })),
    setStartedOn: (date) => setData((d) => ({ ...d, startedOn: date })),
    addGoal: (goal) =>
      updateGoals((d) =>
        withEvenShares({ ...d, goals: [...d.goals, { ...goal, id: newId(), share: 0, createdOn: today }] }),
      ),
    updateGoal: (id, changes) =>
      setData((d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, ...changes } : g)) })),
    removeGoal: (id, movedTo = {}) =>
      updateGoals((d) =>
        withRescaledShares({
          ...d,
          goals: d.goals.map((g) => (g.id === id ? { ...g, removedOn: today, movedTo } : g)),
        }),
      ),
    setGoalShare: (id, share) =>
      updateGoals((d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, share } : g)) })),
    splitGoalsEvenly: () => updateGoals(withEvenShares),
    purchaseGoal: (id) =>
      updateGoals((d) =>
        withRescaledShares({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, purchasedOn: today } : g)) }),
      ),
    markGoalCelebrated: (goalId) =>
      setData((d) =>
        d.celebratedGoals.includes(goalId) ? d : { ...d, celebratedGoals: [...d.celebratedGoals, goalId] },
      ),
    markMonthCelebrated: (monthStart) =>
      setData((d) =>
        d.celebratedMonths.includes(monthStart)
          ? d
          : { ...d, celebratedMonths: [...d.celebratedMonths, monthStart] },
      ),
  };

  return <BudgetContext value={value}>{children}</BudgetContext>;
}

function hasRecurring(lists: RecurringLists): boolean {
  return Object.values(lists).some((items) => items.length > 0);
}

function sharesById(goals: Goal[]): Record<string, number> {
  return Object.fromEntries(goals.map((g) => [g.id, g.share]));
}

/** Gives every active (not bought or removed) goal an equal share. */
function withEvenShares(d: BudgetData): BudgetData {
  const shares = evenShares(d.goals.filter(isActiveGoal).length);
  let next = 0;
  return { ...d, goals: d.goals.map((g) => (isActiveGoal(g) ? { ...g, share: shares[next++] } : g)) };
}

/**
 * Scales active goals' shares back up to 100% in their current proportions (after one is bought
 * or removed). Bought and removed goals keep their share, which still applies to earlier days.
 */
function withRescaledShares(d: BudgetData): BudgetData {
  const active = d.goals.filter(isActiveGoal);
  const shares = rescaleShares(active.map((g) => g.share));
  let next = 0;
  return { ...d, goals: d.goals.map((g) => (isActiveGoal(g) ? { ...g, share: shares[next++] } : g)) };
}

export function useBudget(): BudgetContextValue {
  const ctx = use(BudgetContext);
  if (!ctx) throw new Error('useBudget must be used inside <BudgetProvider>');
  return ctx;
}
