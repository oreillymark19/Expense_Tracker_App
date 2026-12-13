import { emptyBudgetData, type BudgetData, type Expense, type Goal, type LineItem } from './budget';
import type { ISODate } from './dates';

type FixtureOverrides = Partial<BudgetData> & { incomes?: LineItem[]; fixedExpenses?: LineItem[] };

/**
 * A month that is easy to work out by hand: June 2026 has 30 days, $4,000 income − $1,000 fixed
 * expenses = $3,000 discretionary, so a $100 standard budget each day. Tracking starts June 1.
 * `incomes` / `fixedExpenses` replace the lists of its single month snapshot (from June 1, so it
 * also applies to every other month).
 */
export function juneAt100PerDay({ incomes, fixedExpenses, ...overrides }: FixtureOverrides = {}): BudgetData {
  return {
    ...emptyBudgetData('2026-06-01'),
    recurring: [
      {
        from: '2026-06-01',
        incomes: incomes ?? [{ id: 'pay', name: 'Pay', amount: 4000 }],
        fixedExpenses: fixedExpenses ?? [{ id: 'rent', name: 'Rent', amount: 1000 }],
      },
    ],
    ...overrides,
  };
}

/** The same month with these goals, their current shares recorded from June 1. */
export function juneWithGoals(goals: Goal[], expenses: Expense[] = []): BudgetData {
  return juneAt100PerDay({
    goals,
    expenses,
    shareHistory: [{ from: '2026-06-01', shares: Object.fromEntries(goals.map((g) => [g.id, g.share])) }],
  });
}

let nextId = 0;

/** A daily expense, unless `extra` says otherwise. */
export function expense(date: ISODate, amount: number, extra: Partial<Expense> = {}): Expense {
  return { id: `expense-${nextId++}`, date, amount, note: '', ...extra };
}
