import { describe, expect, it } from 'vitest';

import { computeBudget, dailyBreakdown, getPeriod, previousPeriod, variableProgress } from './budget';
import { buildScenario, scenarioAvailable, SCENARIOS } from './dev-scenarios';

describe('variable expenses scenario', () => {
  // Last month: $560 of groceries against $500 (over by $60 on the 26th) and $85 of gas against
  // $150 ($65 unspent). Checked mid-year, in January (last month is December of the year before)
  // and on March 3 (last month is a 28-day February).
  it.each([
    { today: '2026-06-15', overrunDays: 6 },
    { today: '2027-01-10', overrunDays: 6 },
    { today: '2026-03-03', overrunDays: 3 },
  ])('last month has a $60 groceries overrun and a $65 gas underrun (today $today)', ({ today, overrunDays }) => {
    const data = buildScenario('variable-months', today);
    const lastMonth = previousPeriod(getPeriod(today));
    const days = dailyBreakdown(data, lastMonth, today);

    expect(variableProgress(data, lastMonth).map((v) => [v.name, v.left])).toEqual([
      ['Groceries', -60],
      ['Gas', 65],
    ]);
    // $60 split evenly from the 26th to the last day.
    expect(days.filter((d) => d.overrun > 0).map((d) => [d.date.slice(8), d.overrun])).toEqual(
      Array.from({ length: overrunDays }, (_, i) => [String(26 + i), 60 / overrunDays]),
    );
    expect(days.map((d) => d.underrun)).toEqual([...Array(days.length - 1).fill(0), 65]);
  });

  it('this month is in progress, with daily and assigned spending', () => {
    // June 1–14 of the daily pattern: $620. Groceries on June 1 and 8 ($115 each), gas on June 2.
    const summary = computeBudget(buildScenario('variable-months', '2026-06-15'), '2026-06-15');

    expect(summary.spentBeforeToday).toBe(620);
    expect(summary.variables.map((v) => [v.name, v.assigned])).toEqual([
      ['Groceries', 230],
      ['Gas', 42],
    ]);
  });

  it('needs the 3rd of the month or later, so this month has assigned spending', () => {
    expect(scenarioAvailable('variable-months', '2026-06-02')).toBe(false);
    expect(scenarioAvailable('variable-months', '2026-06-03')).toBe(true);

    const summary = computeBudget(buildScenario('variable-months', '2026-06-03'), '2026-06-03');
    expect(summary.variables.map((v) => v.assigned)).toEqual([115, 42]);
  });
});

describe('income change scenario', () => {
  it('months before last keep the old $3,600 income; last month and this one have $4,200', () => {
    const today = '2027-01-10';
    const data = buildScenario('income-change', today);
    const income = (date: string) => computeBudget(data, date).income;

    expect(data.startedOn).toBe('2026-10-01');
    expect(income('2026-10-31')).toBe(3600);
    expect(income('2026-11-30')).toBe(3600);
    expect(income('2026-12-31')).toBe(4200);
    expect(income(today)).toBe(4200);
  });
});

it('every scenario available on the 15th builds a month its summary can be read from', () => {
  for (const { id } of SCENARIOS) {
    expect(scenarioAvailable(id, '2026-06-15')).toBe(true);
    expect(Number.isFinite(computeBudget(buildScenario(id, '2026-06-15'), '2026-06-15').dailyAllowance)).toBe(true);
  }
});
