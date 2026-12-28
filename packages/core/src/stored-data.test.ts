import { describe, expect, it } from 'vitest';
import { emptyBudgetData } from './budget';
import { buildScenario, SCENARIOS } from './dev-scenarios';
import { DATA_VERSION, parseData, serializeData, upgradeData } from './stored-data';
import { expense, juneAt100PerDay } from './test-fixtures';

describe('saved data', () => {
  it('reads back exactly the data it wrote', () => {
    const data = juneAt100PerDay({ expenses: [expense('2026-06-03', 12.5), expense('2026-06-11', 40)] });
    expect(parseData(serializeData(data))).toEqual({ ok: true, data });
  });

  it('round-trips an empty budget', () => {
    const data = emptyBudgetData('2026-06-01');
    expect(parseData(serializeData(data))).toEqual({ ok: true, data });
  });

  it.each(SCENARIOS.map((s) => s.id))('round-trips the %s dev scenario', (id) => {
    const data = buildScenario(id, '2026-12-28');
    expect(parseData(serializeData(data))).toEqual({ ok: true, data });
  });

  it('writes the current version', () => {
    expect(JSON.parse(serializeData(emptyBudgetData('2026-06-01'))).version).toBe(DATA_VERSION);
  });

  it('reads data saved before versioning (a bare BudgetData) as version 1', () => {
    const data = juneAt100PerDay({ expenses: [expense('2026-06-03', 12)] });
    expect(parseData(JSON.stringify(data))).toEqual(upgradeData(data, 1));
    expect(parseData(JSON.stringify(data)).ok).toBe(true);
  });
});

describe('saved data that cannot be read', () => {
  const valid = () => JSON.parse(serializeData(juneAt100PerDay({ expenses: [expense('2026-06-03', 12)] })));

  it('refuses data from a newer version, without guessing', () => {
    expect(parseData(JSON.stringify({ ...valid(), version: DATA_VERSION + 1 }))).toEqual({ ok: false, reason: 'newer' });
  });

  it.each([
    ['text that is not JSON', 'not json {'],
    ['JSON that is not an object', '[1, 2, 3]'],
    ['null', 'null'],
    ['a version that is not a number', JSON.stringify({ ...valid(), version: 'one' })],
    ['version 0', JSON.stringify({ ...valid(), version: 0 })],
  ])('reports %s as damaged', (_, text) => {
    expect(parseData(text)).toEqual({ ok: false, reason: 'damaged' });
  });

  it.each([
    ['a missing list', (f: any) => delete f.data.expenses],
    ['a bad start date', (f: any) => (f.data.startedOn = 'June 1st')],
    ['an expense without an amount', (f: any) => delete f.data.expenses[0].amount],
    ['a month snapshot without its lists', (f: any) => delete f.data.recurring[0].incomes],
  ])('reports data with %s as damaged', (_, damage) => {
    const saved = valid();
    damage(saved);
    expect(parseData(JSON.stringify(saved))).toEqual({ ok: false, reason: 'damaged' });
  });
});
