import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import {
  computeBudget,
  isActiveGoal,
  newId,
  toMonthlyItems,
  type BudgetData,
  type BudgetSettings,
  type BudgetSummary,
  type Expense,
  type ExpenseMode,
  type Goal,
  type LineItem,
} from '@/lib/budget';
import { addDays, todayISO } from '@/lib/dates';
import { evenShares, rescaleShares } from '@/lib/savings';
import { loadString, saveString } from '@/lib/storage';

const STORAGE_KEY = 'budget-data-v1';
/** Developer tools only: days added to the real date. Ignored outside development builds. */
const DAY_OFFSET_KEY = 'dev-day-offset-v1';

export type LineItemKind = 'incomes' | 'fixedExpenses';

function defaultData(): BudgetData {
  return {
    settings: { monthStartDay: 1 },
    incomes: [],
    fixedExpenses: [],
    expenses: [],
    startedOn: todayISO(),
    goals: [],
    shareHistory: [],
    celebratedMonths: [],
    celebratedGoals: [],
  };
}

function loadData(): BudgetData {
  const fallback = defaultData();
  try {
    const raw = loadString(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BudgetData>;
    const expenses = parsed.expenses ?? [];
    // Data saved before `startedOn` existed: treat the first logged expense as the start.
    const earliest = expenses.reduce((min, e) => (e.date < min ? e.date : min), fallback.startedOn);
    const startedOn = parsed.startedOn ?? earliest;
    // Goals saved before shares existed: split evenly (bought ones too, so they keep the money
    // they collected before purchase), counting from the start.
    const goals = parsed.goals ?? [];
    const shares = evenShares(goals.length);
    const migratedGoals = goals.map((g, i) => ({
      ...g,
      share: g.share ?? shares[i],
      createdOn: g.createdOn ?? startedOn,
    }));
    return {
      // Everything is monthly now: older data's `periodType` / `biweeklyAnchor` are dropped and
      // every-2-weeks items are converted to monthly amounts.
      settings: { monthStartDay: parsed.settings?.monthStartDay ?? fallback.settings.monthStartDay },
      incomes: toMonthlyItems(parsed.incomes ?? []),
      fixedExpenses: toMonthlyItems(parsed.fixedExpenses ?? []),
      expenses,
      startedOn,
      goals: migratedGoals,
      // Before share history existed, today's shares applied to every day.
      shareHistory: parsed.shareHistory ?? (goals.length ? [{ from: startedOn, shares: sharesById(migratedGoals) }] : []),
      celebratedMonths: parsed.celebratedMonths ?? [],
      celebratedGoals: parsed.celebratedGoals ?? [],
    };
  } catch {
    return fallback;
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
  addLineItem: (kind: LineItemKind, item: Omit<LineItem, 'id'>) => void;
  removeLineItem: (kind: LineItemKind, id: string) => void;
  updateSettings: (changes: Partial<BudgetSettings>) => void;
  /**
   * Sets the day tracking started (prorating its pay period). The Budget tab only offers dates in
   * the current period, up to today and no later than the earliest logged expense.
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
    // Backups can predate monthly-only amounts, so convert them the same way loading does.
    replaceData: (next) =>
      setData({ ...next, incomes: toMonthlyItems(next.incomes), fixedExpenses: toMonthlyItems(next.fixedExpenses) }),
    summary: computeBudget(data, today),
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
      setData((d) => {
        // Setting up a budget from nothing starts tracking today, so the first month is prorated
        // to the days left in it rather than counting from whenever the app was first opened.
        const empty = d.incomes.length === 0 && d.fixedExpenses.length === 0 && d.expenses.length === 0;
        return {
          ...d,
          [kind]: [...d[kind], { ...item, id: newId() }],
          startedOn: empty ? today : d.startedOn,
        };
      }),
    removeLineItem: (kind, id) =>
      setData((d) => ({ ...d, [kind]: d[kind].filter((i) => i.id !== id) })),
    setStartedOn: (date) => setData((d) => ({ ...d, startedOn: date })),
    updateSettings: (changes) =>
      setData((d) => ({ ...d, settings: { ...d.settings, ...changes } })),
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
