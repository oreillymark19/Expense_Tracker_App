import { describe, expect, it } from 'vitest';

import { computeBudget, dailyBreakdown, getPeriod, type BudgetData, type LineItem } from './budget';
import type { ISODate } from './dates';
import { computeRewards } from './rewards';
import { computeSavings } from './savings';
import { juneAt100PerDay as june } from './test-fixtures';

const pay = (amount: number): LineItem => ({ id: 'pay', name: 'Pay', amount });
const rent: LineItem = { id: 'rent', name: 'Rent', amount: 1000 };
const gym: LineItem = { id: 'gym', name: 'Gym', amount: 300 };

const juneDays = (data: BudgetData, today: ISODate) => dailyBreakdown(data, getPeriod('2026-06-01'), today);
const julyDays = (data: BudgetData, today: ISODate) => dailyBreakdown(data, getPeriod('2026-07-01'), today);

describe('recurring amounts recorded per month', () => {
  // June: $4,000 − $1,000 = $3,000 over 30 days, $100 a day. A raise to $4,410 from July:
  // $3,410 over July's 31 days, $110 a day. Nothing is spent.
  const raise = june({
    recurring: [
      { from: '2026-06-01', incomes: [pay(4000)], fixedExpenses: [rent], variableExpenses: [] },
      { from: '2026-07-01', incomes: [pay(4410)], fixedExpenses: [rent], variableExpenses: [] },
    ],
  });

  it('applies a raise this month to every day of this month', () => {
    const days = julyDays(raise, '2026-07-10');

    expect(days.map((d) => d.baseline)).toEqual(Array(31).fill(110));
    expect(computeBudget(raise, '2026-07-10').income).toBe(4410);
  });

  it("leaves last month's daily budgets and nets unchanged after a raise this month", () => {
    const days = juneDays(raise, '2026-07-10');

    // With nothing spent, June 30's budget is the whole $3,000.
    expect(days[0].allowance).toBe(100);
    expect(days[29].allowance).toBe(3000);
    expect(days.map((d) => d.net)).toEqual(Array(30).fill(100));
    // June's 30 days at $100 plus July 1 to 9 at $110.
    expect(computeRewards(raise, '2026-07-10').totalNet).toBe(3990);
  });

  it("leaves last month's investments and target unchanged after a raise this month", () => {
    // No goals, so every net is invested: June $3,000 with a $400 target; July's target is $441.
    const months = computeSavings(raise, computeRewards(raise, '2026-07-10').history, '2026-07-10').months;

    expect(months[0]).toMatchObject({ start: '2026-06-01', invested: 3000, target: 400 });
    expect(months[1]).toMatchObject({ start: '2026-07-01', invested: 990, target: 441 });
  });

  it("prorates the investment target in the first month from that month's own income", () => {
    // Tracking from June 16: half of June's $400 target. July uses its own $4,410.
    const data = { ...raise, startedOn: '2026-06-16' };
    const months = computeSavings(data, computeRewards(data, '2026-07-10').history, '2026-07-10').months;

    expect(months.map((m) => m.target)).toEqual([200, 441]);
  });

  it('uses the latest month snapshot for later months', () => {
    // August has 31 days too: still $110 a day.
    expect(computeBudget(raise, '2026-08-05').standardToday).toBe(110);
  });

  it('uses the first month snapshot for months before it', () => {
    const data = { ...raise, startedOn: '2026-04-01' };

    expect(dailyBreakdown(data, getPeriod('2026-04-01'), '2026-07-10')[0].baseline).toBe(100);
  });

  it("doesn't apply a fixed expense added this month to last month", () => {
    // July adds a $210 gym: $4,000 − $1,210 = $2,790 over 31 days, $90 a day. June stays at $100.
    const data = june({
      recurring: [
        { from: '2026-06-01', incomes: [pay(4000)], fixedExpenses: [rent], variableExpenses: [] },
        { from: '2026-07-01', incomes: [pay(4000)], fixedExpenses: [rent, { ...gym, amount: 210 }], variableExpenses: [] },
      ],
    });

    expect(juneDays(data, '2026-07-10')[0].baseline).toBe(100);
    expect(computeBudget(data, '2026-07-10').standardToday).toBe(90);
  });

  it("doesn't apply a variable expense estimate added this month to last month", () => {
    // July adds $210 of groceries: $4,000 − $1,000 − $210 = $2,790 over 31 days, $90 a day.
    const groceries: LineItem = { id: 'groceries', name: 'Groceries', amount: 210 };
    const data = june({
      recurring: [
        { from: '2026-06-01', incomes: [pay(4000)], fixedExpenses: [rent], variableExpenses: [] },
        { from: '2026-07-01', incomes: [pay(4000)], fixedExpenses: [rent], variableExpenses: [groceries] },
      ],
    });

    expect(juneDays(data, '2026-07-10')[0].baseline).toBe(100);
    expect(computeBudget(data, '2026-07-10').standardToday).toBe(90);
  });

  it('keeps a fixed expense deleted this month in last month', () => {
    // June had a $300 gym: $4,000 − $1,300 = $2,700 over 30 days, $90 a day. July drops it.
    const data = june({
      recurring: [
        { from: '2026-06-01', incomes: [pay(4000)], fixedExpenses: [rent, gym], variableExpenses: [] },
        { from: '2026-07-01', incomes: [pay(4000)], fixedExpenses: [rent], variableExpenses: [] },
      ],
    });

    expect(juneDays(data, '2026-07-10')[0].baseline).toBe(90);
    expect(computeBudget(data, '2026-07-10').fixed).toBe(1000);
  });
});
