import { describe, expect, it } from 'vitest';

import { computeBudget, dailyBreakdown, getPeriod, nextPeriod, previousPeriod } from './budget';
import type { ISODate } from './dates';
import { expense, juneAt100PerDay as june } from './test-fixtures';

describe('months', () => {
  it('runs from the 1st to the last day of the calendar month containing a date', () => {
    expect(getPeriod('2026-06-15')).toEqual({ start: '2026-06-01', end: '2026-06-30', totalDays: 30 });
  });

  it('includes its own 1st and last day', () => {
    const july = { start: '2026-07-01', end: '2026-07-31', totalDays: 31 };

    expect(getPeriod('2026-07-01')).toEqual(july);
    expect(getPeriod('2026-07-31')).toEqual(july);
  });

  it('gives February 29 days in a leap year and 28 otherwise', () => {
    expect(getPeriod('2028-02-10')).toEqual({ start: '2028-02-01', end: '2028-02-29', totalDays: 29 });
    expect(getPeriod('2026-02-10')).toEqual({ start: '2026-02-01', end: '2026-02-28', totalDays: 28 });
  });

  it('steps to the previous and next month across a year boundary', () => {
    const december = getPeriod('2026-12-20');
    const january = getPeriod('2027-01-05');

    expect(nextPeriod(december)).toEqual({ start: '2027-01-01', end: '2027-01-31', totalDays: 31 });
    expect(previousPeriod(january)).toEqual({ start: '2026-12-01', end: '2026-12-31', totalDays: 31 });
  });

  it("divides discretionary money by the month's own number of days", () => {
    // The June fixture moved to February 2026, which has 28 days: $3,800 − $1,000 = $2,800, so $100 a day.
    const february = june({ incomes: [{ id: 'pay', name: 'Pay', amount: 3800 }], startedOn: '2026-02-01' });

    expect(computeBudget(february, '2026-02-01').standardToday).toBe(100);
  });
});

describe('current-month summary', () => {
  it('gives discretionary money and an even standard budget for a simple month', () => {
    const summary = computeBudget(june(), '2026-06-01');

    expect(summary.discretionary).toBe(3000);
    expect(summary.standardToday).toBe(100);
    expect(summary.dailyAllowance).toBe(100);
    expect(summary.rolledOver).toBe(0);
  });

  it('rolls unspent money from an under-budget day into the days left', () => {
    // $87 of $100 unspent on June 1: $2,987 over 29 days = $103, $3 above standard.
    const summary = computeBudget(june({ expenses: [expense('2026-06-01', 13)] }), '2026-06-02');

    expect(summary.dailyAllowance).toBeCloseTo(103, 9);
    expect(summary.rolledOver).toBeCloseTo(3, 9);
    expect(summary.standardToday).toBe(100);
  });

  it('takes overspending on an over-budget day out of the days left', () => {
    // $58 over on June 1: $2,842 over 29 days = $98, $2 below standard.
    const summary = computeBudget(june({ expenses: [expense('2026-06-01', 158)] }), '2026-06-02');

    expect(summary.dailyAllowance).toBeCloseTo(98, 9);
    expect(summary.rolledOver).toBeCloseTo(-2, 9);
    expect(summary.standardToday).toBe(100);
  });

  it('never counts an excluded expense', () => {
    const summary = computeBudget(june({ expenses: [expense('2026-06-01', 900, { excluded: true })] }), '2026-06-01');

    expect(summary.spentToday).toBe(0);
    expect(summary.leftToday).toBe(100);
    expect(summary.remainingInPeriod).toBe(3000);
  });

  it('prorates the first month from the tracking start', () => {
    // Tracking from June 16 leaves 15 of 30 days: $2,000 income − $500 fixed = $1,500, still $100 a day.
    const summary = computeBudget(june({ startedOn: '2026-06-16' }), '2026-06-16');

    expect(summary.income).toBe(2000);
    expect(summary.discretionary).toBe(1500);
    expect(summary.activeDays).toBe(15);
    expect(summary.dailyAllowance).toBe(100);
  });
});

describe('variable expenses', () => {
  // $400 groceries + $200 gas: $4,000 − $1,000 − $600 = $2,400 over 30 days, $80 a day.
  const estimates = [
    { id: 'groceries', name: 'Groceries', amount: 400 },
    { id: 'gas', name: 'Gas', amount: 200 },
  ];

  it('takes variable expense estimates out of discretionary money', () => {
    const summary = computeBudget(june({ variableExpenses: estimates }), '2026-06-01');

    expect(summary.variable).toBe(600);
    expect(summary.discretionary).toBe(2400);
    expect(summary.standardToday).toBe(80);
  });

  it('gives every tracked day of the month the same standard budget', () => {
    const days = dailyBreakdown(june({ variableExpenses: estimates }), getPeriod('2026-06-01'), '2026-06-10');

    expect(days.map((d) => d.baseline)).toEqual(Array(30).fill(80));
  });

  it('prorates estimates in the first month', () => {
    // Tracking from June 16, 15 of 30 days: $2,000 − $500 − $300 = $1,200, still $80 a day.
    const summary = computeBudget(june({ variableExpenses: estimates, startedOn: '2026-06-16' }), '2026-06-16');

    expect(summary.variable).toBe(300);
    expect(summary.discretionary).toBe(1200);
    expect(summary.standardToday).toBe(80);
  });
});

describe('assigned expenses', () => {
  // $400 groceries + $200 gas: $2,400 over June's 30 days, $80 a day.
  const estimates = [
    { id: 'groceries', name: 'Groceries', amount: 400 },
    { id: 'gas', name: 'Gas', amount: 200 },
  ];
  const june1 = (days: ReturnType<typeof dailyBreakdown>) => days[0];

  it('leaves daily budgets, nets and statuses unchanged while within the estimate', () => {
    const data = june({ variableExpenses: estimates, expenses: [expense('2026-06-01', 150, { assignedTo: 'groceries' })] });
    const days = dailyBreakdown(data, getPeriod('2026-06-01'), '2026-06-03');

    expect(june1(days)).toMatchObject({ allowance: 80, spent: 0, net: 80, status: 'saved' });
    // June 1 spent nothing from its daily budget: $2,400 over the 29 days left.
    expect(days[1].allowance).toBeCloseTo(2400 / 29, 9);
    expect(computeBudget(data, '2026-06-01').leftToday).toBe(80);
  });

  it('judges a day only on its daily expenses when it also has an assigned one', () => {
    // $70 daily is within the $80 budget; the $150 assigned expense is left out.
    const data = june({
      variableExpenses: estimates,
      expenses: [expense('2026-06-01', 70), expense('2026-06-01', 150, { assignedTo: 'groceries' })],
    });

    expect(june1(dailyBreakdown(data, getPeriod('2026-06-01'), '2026-06-02'))).toMatchObject({
      spent: 70,
      net: 10,
      status: 'saved',
    });
  });

  it('never counts an excluded expense, even one that is also assigned', () => {
    const data = june({
      variableExpenses: estimates,
      expenses: [expense('2026-06-01', 150, { assignedTo: 'groceries', excluded: true })],
    });

    expect(june1(dailyBreakdown(data, getPeriod('2026-06-01'), '2026-06-02'))).toMatchObject({ spent: 0, net: 80 });
  });

  it('counts an expense assigned to a variable expense its month does not have as daily', () => {
    // Groceries exists in June only; a July expense assigned to it is a daily expense.
    // July: $4,100 − $1,000 = $3,100 over 31 days, $100 a day.
    const data = june({
      recurring: [
        { from: '2026-06-01', incomes: [{ id: 'pay', name: 'Pay', amount: 4000 }], fixedExpenses: [], variableExpenses: estimates },
        { from: '2026-07-01', incomes: [{ id: 'pay', name: 'Pay', amount: 4100 }], fixedExpenses: [{ id: 'rent', name: 'Rent', amount: 1000 }], variableExpenses: [] },
      ],
      expenses: [expense('2026-07-01', 30, { assignedTo: 'groceries' }), expense('2026-07-02', 20, { assignedTo: 'nothing' })],
    });
    const days = dailyBreakdown(data, getPeriod('2026-07-01'), '2026-07-03');

    expect(days[0]).toMatchObject({ spent: 30, net: 70 });
    expect(days[1]).toMatchObject({ spent: 20, net: 80 });
  });
});

describe('day-by-day breakdown', () => {
  const month = { start: '2026-06-01', end: '2026-06-30', totalDays: 30 };
  const day = (days: ReturnType<typeof dailyBreakdown>, date: ISODate) => days.find((d) => d.date === date)!;

  it('gives each finished day a net of its standard budget minus what it spent', () => {
    const days = dailyBreakdown(june({ expenses: [expense('2026-06-01', 13), expense('2026-06-02', 130)] }), month, '2026-06-03');

    expect(day(days, '2026-06-01').net).toBe(87);
    expect(day(days, '2026-06-02').net).toBe(-30);
  });

  it('marks a day under budget when spending stays within its daily budget, even with a negative net', () => {
    // June 2's daily budget is $103 after June 1's rollover; spending $102 stays within it but is $2 over standard.
    const days = dailyBreakdown(june({ expenses: [expense('2026-06-01', 13), expense('2026-06-02', 102)] }), month, '2026-06-03');

    expect(day(days, '2026-06-01').status).toBe('saved');
    expect(day(days, '2026-06-02').status).toBe('saved');
    expect(day(days, '2026-06-02').net).toBe(-2);
  });

  it('leaves an excluded expense out of a finished day', () => {
    const days = dailyBreakdown(june({ expenses: [expense('2026-06-01', 900, { excluded: true })] }), month, '2026-06-02');

    expect(day(days, '2026-06-01')).toMatchObject({ spent: 0, net: 100, status: 'saved' });
  });

  it('marks a day over budget when spending exceeds its daily budget', () => {
    const days = dailyBreakdown(june({ expenses: [expense('2026-06-01', 101)] }), month, '2026-06-02');

    expect(day(days, '2026-06-01').status).toBe('over');
  });

  it('counts a day with nothing spent as under budget, even when its daily budget is negative', () => {
    // Overspending the whole month on June 1 leaves June 2 a negative daily budget.
    const days = dailyBreakdown(june({ expenses: [expense('2026-06-01', 3100)] }), month, '2026-06-03');

    expect(day(days, '2026-06-02').allowance).toBeLessThan(0);
    expect(day(days, '2026-06-02').status).toBe('saved');
  });

  it('leaves days before the tracking start untracked, with no budget', () => {
    const days = dailyBreakdown(june({ startedOn: '2026-06-16' }), month, '2026-06-20');

    expect(day(days, '2026-06-15')).toMatchObject({ status: 'untracked', allowance: 0, net: 0 });
    expect(day(days, '2026-06-16')).toMatchObject({ status: 'saved', allowance: 100, net: 100 });
  });

  it('labels today and later days as today and future', () => {
    const days = dailyBreakdown(june(), month, '2026-06-10');

    expect(day(days, '2026-06-10').status).toBe('today');
    expect(day(days, '2026-06-11').status).toBe('future');
  });
});
