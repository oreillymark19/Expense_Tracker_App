import { describe, expect, it } from 'vitest';

import { dailyBreakdown, getPeriod, type BudgetData, type Expense, type Goal } from './budget';
import { addDays, type ISODate } from './dates';
import { computeRewards } from './rewards';
import { computeSavings } from './savings';
import { expense, juneAt100PerDay } from './test-fixtures';

// June 2026 with $400 groceries and $200 gas estimates: $4,000 − $1,000 − $600 = $2,400 over 30
// days, an $80 standard budget each day.
const estimates = [
  { id: 'groceries', name: 'Groceries', amount: 400 },
  { id: 'gas', name: 'Gas', amount: 200 },
];
const june = (expenses: Expense[], extra: Partial<BudgetData> = {}): BudgetData =>
  juneAt100PerDay({ variableExpenses: estimates, expenses, ...extra });
const juneDays = (data: BudgetData, today: ISODate) => dailyBreakdown(data, getPeriod('2026-06-01'), today);
const day = (n: number) => `2026-06-${String(n).padStart(2, '0')}`;

/** A daily expense of `amount` on each day from `from` to `to`, inclusive. */
function dailyFrom(from: number, to: number, amount: number): Expense[] {
  const out: Expense[] = [];
  for (let d = day(from); d <= day(to); d = addDays(d, 1)) out.push(expense(d, amount));
  return out;
}

const groceries = (date: ISODate, amount: number) => expense(date, amount, { assignedTo: 'groceries' });
const gas = (date: ISODate, amount: number) => expense(date, amount, { assignedTo: 'gas' });

// Every June day spends exactly its $80, and groceries get $100: $300 of groceries and all $200
// of gas go unspent, a $500 underrun.
const underBoth = [...dailyFrom(1, 30, 80), groceries(day(10), 100)];

describe('underruns', () => {
  it('adds nothing while the month is still running', () => {
    const days = juneDays(june(underBoth), day(30));

    expect(days[29]).toMatchObject({ status: 'today', net: 0 });
    expect(days.reduce((sum, d) => sum + d.net, 0)).toBe(0);
  });

  it("adds each variable expense's unspent estimate to the last day's net once the month is over", () => {
    const days = juneDays(june(underBoth), '2026-07-01');

    expect(days[29].net).toBe(500);
    expect(days[28].net).toBe(0);
  });

  it("leaves the last day's under/over status alone", () => {
    // June 30 spends $90 of its $80 budget: over, even with the $500 underrun in its net.
    const data = june([...dailyFrom(1, 29, 80), expense(day(30), 90), groceries(day(10), 100)]);

    expect(juneDays(data, '2026-07-01')[29]).toMatchObject({ status: 'over', net: 490 });
  });

  it('splits the underrun half to investments and half to goals, in the month it belongs to', () => {
    const bike: Goal = { id: 'bike', name: 'Bike', emoji: '🚲', target: 1000, share: 100, createdOn: day(1) };
    const data = june(underBoth, { goals: [bike], shareHistory: [{ from: day(1), shares: { bike: 100 } }] });
    const savings = computeSavings(data, computeRewards(data, '2026-07-01').history, '2026-07-01');

    expect(savings.invested).toBe(250);
    expect(savings.activeGoals[0].funded).toBe(250);
    expect(savings.months[0]).toMatchObject({ start: '2026-06-01', invested: 250 });
    expect(savings.periodInvested).toBe(0);
  });

  it("makes a finished month's nets add up to what was left after every counted cost", () => {
    // $800 of daily spending on June 1–10; groceries $460, $60 over; gas $50, $150 under.
    // $2,400 − $800 − $60 + $150 = $1,690.
    const data = june([...dailyFrom(1, 10, 80), groceries(day(11), 460), gas(day(3), 50)]);
    const total = juneDays(data, '2026-07-01').reduce((sum, d) => sum + d.net, 0);

    expect(total).toBeCloseTo(1690, 9);
  });
});
