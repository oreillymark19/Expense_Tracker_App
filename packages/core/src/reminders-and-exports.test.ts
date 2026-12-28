import { describe, expect, it } from 'vitest';
import { emptyBudgetData } from './budget';
import { isBackupDue, unreadableDataFileName } from './backup';
import { monthlySpending } from './monthly-spending';
import { expensesCsv, spreadsheetFileName } from './spreadsheet';
import { expense, juneAt100PerDay } from './test-fixtures';

describe('backup due', () => {
  const data = juneAt100PerDay();

  it('is never due with no data to lose', () => {
    expect(isBackupDue(emptyBudgetData('2026-06-01'), null, '2026-06-20')).toBe(false);
  });

  it('is due when there has never been a backup', () => {
    expect(isBackupDue(data, null, '2026-06-01')).toBe(true);
  });

  it('counts an expense alone as data', () => {
    const onlyExpense = { ...emptyBudgetData('2026-06-01'), expenses: [expense('2026-06-02', 5)] };
    expect(isBackupDue(onlyExpense, null, '2026-06-02')).toBe(true);
  });

  it('becomes due 14 days after the last backup', () => {
    expect(isBackupDue(data, '2026-06-01', '2026-06-14')).toBe(false);
    expect(isBackupDue(data, '2026-06-01', '2026-06-15')).toBe(true);
  });

  it('names the unreadable data file after the day', () => {
    expect(unreadableDataFileName('2026-12-28')).toBe('daily-budget-unreadable-data-2026-12-28.json');
  });
});

describe('spreadsheet export', () => {
  const groceries = { id: 'groceries', name: 'Groceries', amount: 400 };
  const lines = (csv: string) => csv.replace(/^\uFEFF/, '').split('\r\n');

  it('lists every expense oldest first with its type', () => {
    const data = juneAt100PerDay({
      variableExpenses: [groceries],
      expenses: [
        expense('2026-06-09', 1200, { note: 'Flight', excluded: true }),
        expense('2026-06-02', 12.5, { note: 'Lunch', location: 'Cafe' }),
        expense('2026-06-05', 86.2, { note: 'Weekly shop', assignedTo: 'groceries' }),
      ],
    });
    expect(lines(expensesCsv(data))).toEqual([
      'Date,Amount,Note,Location,Type',
      '2026-06-02,12.50,Lunch,Cafe,Daily',
      '2026-06-05,86.20,Weekly shop,,Groceries',
      '2026-06-09,1200.00,Flight,,Excluded',
      '',
    ]);
  });

  it('starts with a byte order mark so Excel reads UTF-8', () => {
    expect(expensesCsv(juneAt100PerDay()).startsWith('\uFEFFDate,')).toBe(true);
  });

  it('quotes fields with commas, quotes or line breaks', () => {
    const data = juneAt100PerDay({ expenses: [expense('2026-06-02', 3, { note: 'Coffee, "large"\nto go' })] });
    expect(lines(expensesCsv(data))[1]).toBe('2026-06-02,3.00,"Coffee, ""large""\nto go",,Daily');
  });

  it('calls an expense assigned to a variable expense missing from its month Daily', () => {
    const data = juneAt100PerDay({ expenses: [expense('2026-06-02', 3, { assignedTo: 'gone' })] });
    expect(lines(expensesCsv(data))[1]).toBe('2026-06-02,3.00,,,Daily');
  });

  it('names the file after the day', () => {
    expect(spreadsheetFileName('2026-12-28')).toBe('daily-budget-expenses-2026-12-28.csv');
  });
});

describe('monthly spending', () => {
  it('gives each month its daily expenses and discretionary money, oldest first', () => {
    const data = juneAt100PerDay({
      expenses: [
        expense('2026-06-03', 40),
        expense('2026-06-20', 60),
        expense('2026-06-21', 999, { excluded: true }),
        expense('2026-07-02', 25),
      ],
    });
    expect(
      monthlySpending(data, '2026-07-10').map((m) => [m.period.start, m.spent, m.discretionary, m.running]),
    ).toEqual([
      ['2026-06-01', 100, 3000, false],
      ['2026-07-01', 25, 3000, true],
    ]);
  });

  it('prorates the first month', () => {
    // Tracking from June 16: 15 of June's 30 days, so half of $3,000.
    const data = juneAt100PerDay({ startedOn: '2026-06-16' });
    expect(monthlySpending(data, '2026-06-20')[0].discretionary).toBeCloseTo(1500);
  });

  it('keeps only the last six months', () => {
    const months = monthlySpending(juneAt100PerDay(), '2027-01-15');
    expect(months.map((m) => m.period.start)).toEqual([
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
    ]);
  });
});
