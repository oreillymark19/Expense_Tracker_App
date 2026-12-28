import { describe, expect, it } from 'vitest';

import { computeBudget, dailyBreakdown, getPeriod, type BudgetData, type Expense } from './budget';
import { addDays, type ISODate } from './dates';
import { expense, juneAt100PerDay } from './test-fixtures';

// June 2026 with $400 groceries and $200 gas estimates: $4,000 − $1,000 − $600 = $2,400 over 30
// days, an $80 standard budget each day.
const estimates = [
  { id: 'groceries', name: 'Groceries', amount: 400 },
  { id: 'gas', name: 'Gas', amount: 200 },
];
const june = (expenses: Expense[]): BudgetData => juneAt100PerDay({ variableExpenses: estimates, expenses });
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

// June 1–10 each spend exactly their $80. Groceries get $300 on June 5 (within the $400
// estimate) and $160 on June 11: $460, $60 over. June 11 has 20 days left, so $3 a day.
// June 11 spends $77, exactly its lowered budget.
const crossing = [...dailyFrom(1, 10, 80), groceries(day(5), 300), groceries(day(11), 160), expense(day(11), 77)];

describe('overruns', () => {
  it('lowers the daily budget and net of the crossing day and every later day by the same amount', () => {
    const days = juneDays(june(crossing), day(13));

    // June 11: ($2,400 − $800 − $60) / 20 = $77. June 12: ($2,400 − $877 − $60) / 19 = $77.
    expect(days[10]).toMatchObject({ allowance: 77, overrun: 3, net: 0, status: 'saved' });
    expect(days[11]).toMatchObject({ allowance: 77, overrun: 3, rollover: -3 });
    expect(days[29]).toMatchObject({ overrun: 3 });
  });

  it('leaves days before the crossing alone', () => {
    const days = juneDays(june(crossing), day(13));

    expect(days[4]).toMatchObject({ allowance: 80, overrun: 0, spent: 80, net: 0 });
    expect(days[9]).toMatchObject({ allowance: 80, overrun: 0, net: 0 });
  });

  it("adds up the month's overrun shares to the total overrun", () => {
    const total = juneDays(june(crossing), day(13)).reduce((sum, d) => sum + d.overrun, 0);

    expect(total).toBeCloseTo(60, 9);
  });

  it('takes a later assigned expense past the estimate out in full from its own day', () => {
    // $38 more groceries on June 12, with 19 days left: $2 a day more from June 12.
    // June 12: ($2,400 − $877 − $60 − $38) / 19 = $75.
    const days = juneDays(june([...crossing, groceries(day(12), 38)]), day(13));

    expect(days[10]).toMatchObject({ allowance: 77, overrun: 3 });
    expect(days[11]).toMatchObject({ allowance: 75, overrun: 5, net: 75 });
  });

  it("doesn't let one variable expense's underrun offset another's overrun", () => {
    // Gas has $150 of its $200 left, yet groceries' $60 overrun still applies in full.
    const days = juneDays(june([...crossing, gas(day(3), 50)]), day(13));

    expect(days[10]).toMatchObject({ allowance: 77, overrun: 3 });
  });

  it('has no effect while a variable expense stays under its estimate', () => {
    const days = juneDays(june([...dailyFrom(1, 10, 80), gas(day(3), 150)]), day(13));

    expect(days.every((d) => d.overrun === 0)).toBe(true);
    expect(days[10]).toMatchObject({ allowance: 80, net: 80 });
  });

  it("leaves today's budget alone for an overrun dated later in the month", () => {
    // A $460 grocery expense logged ahead for June 20 doesn't lower June 11's $80 budget.
    const data = june([...dailyFrom(1, 10, 80), groceries(day(20), 460)]);

    expect(computeBudget(data, day(11)).dailyAllowance).toBe(80);
    expect(juneDays(data, day(11))[10].allowance).toBe(80);
  });

  it('can turn a later day over budget even when it spends less than the standard budget', () => {
    // June 11's budget is $77 after the overrun, so $79 is over even though it's under $80.
    const data = june([...dailyFrom(1, 10, 80), groceries(day(11), 460), expense(day(11), 79)]);

    expect(juneDays(data, day(12))[10]).toMatchObject({ allowance: 77, status: 'over' });
  });

  it("shows today's overrun as negative rollover and includes it in tomorrow's budget", () => {
    // Today is June 11: $77 budget, $3 below standard. Tomorrow: ($2,400 − $877 − $60) / 19 = $77.
    const summary = computeBudget(june(crossing), day(11));

    expect(summary.dailyAllowance).toBe(77);
    expect(summary.rolledOver).toBe(-3);
    expect(summary.tomorrowAllowance).toBe(77);
  });

  it("reports each variable expense's estimate, assigned total and what is left or over", () => {
    const summary = computeBudget(june([...crossing, gas(day(3), 50)]), day(13));

    expect(summary.variables).toEqual([
      { id: 'groceries', name: 'Groceries', estimate: 400, assigned: 460, left: -60 },
      { id: 'gas', name: 'Gas', estimate: 200, assigned: 50, left: 150 },
    ]);
  });
});
