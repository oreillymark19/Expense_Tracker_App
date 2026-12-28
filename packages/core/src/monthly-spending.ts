// Daily expenses month by month, for the Month tab's chart.
import { type BudgetData, dailyBreakdown, getPeriod, type Period, periodTotals, previousPeriod } from './budget';
import type { ISODate } from './dates';

export type MonthSpending = {
  period: Period;
  /** The month's daily expenses (assigned and excluded expenses left out), so far if running. */
  spent: number;
  /** The month's discretionary money: the whole month's, and prorated in the first month. */
  discretionary: number;
  /** True for the month containing `today`, whose spending is still filling in. */
  running: boolean;
};

/**
 * The last `count` months from the first month (the one containing the tracking start) to the
 * month containing `today`, oldest first.
 */
export function monthlySpending(data: BudgetData, today: ISODate, count = 6): MonthSpending[] {
  const first = getPeriod(data.startedOn).start;
  const months: MonthSpending[] = [];
  for (let p = getPeriod(today); p.start >= first && months.length < count; p = previousPeriod(p)) {
    const spent = dailyBreakdown(data, p, today).reduce((total, d) => total + d.spent, 0);
    months.unshift({ period: p, spent, discretionary: periodTotals(data, p).discretionary, running: p.end >= today });
  }
  return months;
}
