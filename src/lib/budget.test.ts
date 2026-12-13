import { describe, expect, it } from 'vitest';

import { computeBudget, dailyBreakdown } from './budget';
import type { ISODate } from './dates';
import { expense, juneAt100PerDay as june } from './test-fixtures';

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
