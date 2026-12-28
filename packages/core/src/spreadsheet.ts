// The spreadsheet export: every expense as a CSV file, for reading in Numbers, Excel or Google
// Sheets. It is not a backup: nothing can be restored from it (that is `backup.ts`).
import { type BudgetData, type Expense, expenseKind, recurringFor } from './budget';
import type { ISODate } from './dates';

const HEADER = ['Date', 'Amount', 'Note', 'Location', 'Type'];

/**
 * One row per expense, oldest first. Type is `Daily`, the variable expense's name for an assigned
 * expense, or `Excluded`, as `expenseKind` decides. Amounts are plain numbers with two decimals.
 * Starts with a byte order mark so Excel reads it as UTF-8, and uses CRLF line endings (RFC 4180).
 */
export function expensesCsv(data: BudgetData): string {
  const rows = [...data.expenses]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((e) => [e.date, e.amount.toFixed(2), e.note, e.location ?? '', typeLabel(data, e)]);
  return '\uFEFF' + [HEADER, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

export function spreadsheetFileName(today: ISODate): string {
  return `daily-budget-expenses-${today}.csv`;
}

function typeLabel(data: BudgetData, e: Expense): string {
  const kind = expenseKind(data, e);
  if (kind === 'excluded') return 'Excluded';
  if (kind === 'daily') return 'Daily';
  return recurringFor(data, e.date).variableExpenses.find((v) => v.id === e.assignedTo)!.name;
}

/** Quotes a field that holds a comma, quote or line break, doubling any quotes inside. */
function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
