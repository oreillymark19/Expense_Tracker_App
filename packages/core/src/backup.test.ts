import { describe, expect, it } from 'vitest';
import { emptyBudgetData } from './budget';
import { backupFileName, parseBackup, serializeBackup, summarizeBackup } from './backup';
import { expense, juneAt100PerDay } from './test-fixtures';

const exportedAt = '2026-06-20T18:30:00.000Z';

describe('backup files', () => {
  it('reads back exactly the data it wrote', () => {
    const data = juneAt100PerDay({ expenses: [expense('2026-06-03', 12.5), expense('2026-06-11', 40)] });
    expect(parseBackup(serializeBackup(data, exportedAt))).toEqual({ ok: true, data, exportedAt });
  });

  it('round-trips an empty budget', () => {
    const data = emptyBudgetData('2026-06-01');
    expect(parseBackup(serializeBackup(data, exportedAt))).toEqual({ ok: true, data, exportedAt });
  });

  it('names the file after the day it was made', () => {
    expect(backupFileName('2026-12-27')).toBe('daily-budget-backup-2026-12-27.json');
  });

  it('summarizes a backup by its expenses', () => {
    const data = juneAt100PerDay({ expenses: [expense('2026-06-20', 5), expense('2026-06-03', 10)] });
    expect(summarizeBackup(data)).toEqual({ expenseCount: 2, latestExpenseDate: '2026-06-20' });
    expect(summarizeBackup(emptyBudgetData('2026-06-01'))).toEqual({ expenseCount: 0, latestExpenseDate: null });
  });
});

describe('parseBackup rejects files that are not a backup', () => {
  const valid = () => JSON.parse(serializeBackup(juneAt100PerDay({ expenses: [expense('2026-06-03', 12)] }), exportedAt));
  const rejects = (text: string) => {
    const result = parseBackup(text);
    expect(result.ok).toBe(false);
    return result.ok ? '' : result.error;
  };

  it('rejects text that is not JSON', () => {
    expect(rejects('not json {')).toMatch(/not a backup file/i);
  });

  it('rejects JSON from something else', () => {
    expect(rejects(JSON.stringify({ hello: 'world' }))).toMatch(/not a backup file/i);
    expect(rejects('[1, 2, 3]')).toMatch(/not a backup file/i);
    expect(rejects('null')).toMatch(/not a backup file/i);
  });

  it('rejects a backup from a newer version of the app', () => {
    expect(rejects(JSON.stringify({ ...valid(), version: 2 }))).toMatch(/newer version/i);
  });

  it.each([
    ['a missing list', (f: any) => delete f.data.expenses],
    ['a list that is not a list', (f: any) => (f.data.goals = {})],
    ['a bad start date', (f: any) => (f.data.startedOn = 'June 1st')],
    ['an expense without an amount', (f: any) => delete f.data.expenses[0].amount],
    ['an expense with a bad date', (f: any) => (f.data.expenses[0].date = '2026-6-3')],
    ['a month snapshot without its lists', (f: any) => delete f.data.recurring[0].incomes],
  ])('rejects a damaged backup: %s', (_, damage) => {
    const file = valid();
    damage(file);
    expect(rejects(JSON.stringify(file))).toMatch(/damaged/i);
  });
});
