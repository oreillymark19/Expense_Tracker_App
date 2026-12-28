// Every change to `BudgetData`, as a plain function `(data, today, ...args) => BudgetData`.
// The Expo and web apps both apply these, so the rules they hold stay in one place.
import {
  type BudgetData,
  type Expense,
  type ExpenseAssignment,
  type Goal,
  isActiveGoal,
  type LineItem,
  newId,
  type RecurringLists,
  removeRecurringItem,
  updateRecurring,
} from './budget';
import type { ISODate } from './dates';
import { evenShares, rescaleShares } from './savings';

export type LineItemKind = keyof RecurringLists;

// Expenses

/** Adds an expense. A backdated one before the start date extends tracking back to its day. */
export function addExpense(d: BudgetData, _today: ISODate, expense: Omit<Expense, 'id'>): BudgetData {
  return {
    ...d,
    expenses: [...d.expenses, { ...expense, id: newId() }],
    startedOn: expense.date < d.startedOn ? expense.date : d.startedOn,
  };
}

/** Replaces an expense. Redating it before the start date extends tracking back to its day. */
export function updateExpense(
  d: BudgetData,
  _today: ISODate,
  id: string,
  changes: Omit<Expense, 'id'>,
): BudgetData {
  return {
    ...d,
    expenses: d.expenses.map((e) => (e.id === id ? { ...changes, id } : e)),
    startedOn: changes.date < d.startedOn ? changes.date : d.startedOn,
  };
}

export function removeExpense(d: BudgetData, _today: ISODate, id: string): BudgetData {
  return { ...d, expenses: d.expenses.filter((e) => e.id !== id) };
}

/** Makes an expense daily, assigned to a variable expense, or excluded. */
export function setExpenseAssignment(
  d: BudgetData,
  _today: ISODate,
  id: string,
  { excluded, assignedTo }: ExpenseAssignment,
): BudgetData {
  return { ...d, expenses: d.expenses.map((e) => (e.id === id ? { ...e, excluded, assignedTo } : e)) };
}

// Income, fixed and variable expenses: every change goes through `updateRecurring` (ADR-0001),
// so it applies to the whole current month and every later month.

/** Adds a recurring item from the current month on; earlier months don't have it. */
export function addLineItem(
  d: BudgetData,
  today: ISODate,
  kind: LineItemKind,
  item: Omit<LineItem, 'id'>,
): BudgetData {
  return updateRecurring(d, today, (lists) => ({ ...lists, [kind]: [...lists[kind], { ...item, id: newId() }] }));
}

/**
 * Changes a recurring item's name or amount for the whole current month and later months
 * (keeping its id); earlier months keep the old values.
 */
export function updateLineItem(
  d: BudgetData,
  today: ISODate,
  kind: LineItemKind,
  id: string,
  changes: Omit<LineItem, 'id'>,
): BudgetData {
  return updateRecurring(d, today, (lists) => ({
    ...lists,
    [kind]: lists[kind].map((i) => (i.id === id ? { ...changes, id } : i)),
  }));
}

/**
 * Removes a recurring item from the current month on; earlier months keep it. Removing a
 * variable expense turns this month's and later expenses assigned to it into daily expenses.
 */
export function removeLineItem(d: BudgetData, today: ISODate, kind: LineItemKind, id: string): BudgetData {
  return removeRecurringItem(d, today, kind, id);
}

/**
 * Sets the day tracking started (prorating its month). The Budget tab only offers dates in
 * the current month, up to today and no later than the earliest logged expense.
 */
export function setStartedOn(d: BudgetData, _today: ISODate, date: ISODate): BudgetData {
  return { ...d, startedOn: date };
}

// Goals: every share change goes through `updateGoals`, which records today's shares.

function sharesById(goals: Goal[]): Record<string, number> {
  return Object.fromEntries(goals.map((g) => [g.id, g.share]));
}

/**
 * Applies a goal change and records the resulting shares as taking effect today, so earlier
 * days keep their split. Any new action that changes shares must use it.
 */
function updateGoals(d: BudgetData, today: ISODate, change: (d: BudgetData) => BudgetData): BudgetData {
  const next = change(d);
  const snapshot = { from: today, shares: sharesById(next.goals) };
  const kept = next.shareHistory.filter((s) => s.from < today);
  return { ...next, shareHistory: [...kept, snapshot] };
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

/** Adds a goal and splits the goal half evenly across all active goals. */
export function addGoal(d: BudgetData, today: ISODate, goal: Omit<Goal, 'id' | 'share' | 'createdOn'>): BudgetData {
  return updateGoals(d, today, (d) =>
    withEvenShares({ ...d, goals: [...d.goals, { ...goal, id: newId(), share: 0, createdOn: today }] }),
  );
}

export function updateGoal(
  d: BudgetData,
  _today: ISODate,
  id: string,
  changes: Pick<Goal, 'name' | 'emoji' | 'target' | 'targetDate'>,
): BudgetData {
  return { ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, ...changes } : g)) };
}

/**
 * Removes a goal from today on. Its money moves to the goals in `movedTo` (goal id → weight);
 * what they can't hold, or all of it when `movedTo` is empty, goes to investments. Earlier days
 * are unchanged. A bought goal's money was spent, so removing it moves nothing.
 */
export function removeGoal(
  d: BudgetData,
  today: ISODate,
  id: string,
  movedTo: Record<string, number> = {},
): BudgetData {
  return updateGoals(d, today, (d) =>
    withRescaledShares({
      ...d,
      goals: d.goals.map((g) => (g.id === id ? { ...g, removedOn: today, movedTo } : g)),
    }),
  );
}

export function setGoalShare(d: BudgetData, today: ISODate, id: string, share: number): BudgetData {
  return updateGoals(d, today, (d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, share } : g)) }));
}

export function splitGoalsEvenly(d: BudgetData, today: ISODate): BudgetData {
  return updateGoals(d, today, withEvenShares);
}

/** Marks a goal bought: it keeps what it has and stops receiving money. */
export function purchaseGoal(d: BudgetData, today: ISODate, id: string): BudgetData {
  return updateGoals(d, today, (d) =>
    withRescaledShares({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, purchasedOn: today } : g)) }),
  );
}

// Celebrations

export function markGoalCelebrated(d: BudgetData, _today: ISODate, goalId: string): BudgetData {
  return d.celebratedGoals.includes(goalId) ? d : { ...d, celebratedGoals: [...d.celebratedGoals, goalId] };
}

export function markMonthCelebrated(d: BudgetData, _today: ISODate, monthStart: ISODate): BudgetData {
  return d.celebratedMonths.includes(monthStart) ? d : { ...d, celebratedMonths: [...d.celebratedMonths, monthStart] };
}
