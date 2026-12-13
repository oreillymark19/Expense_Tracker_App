import { addDays, daysBetween, parseISODate, toISODate, type ISODate } from './dates';

/** A recurring income or fixed expense. `amount` is per month. */
export type LineItem = {
  id: string;
  name: string;
  amount: number;
};

/**
 * Line items as stored by older versions, which could be paid every 2 weeks: those are converted
 * to their monthly amount (× 26 ÷ 12, rounded to the cent) and the `frequency` field is dropped.
 */
export function toMonthlyItems(items: (LineItem & { frequency?: string })[]): LineItem[] {
  return items.map(({ frequency, ...item }) =>
    frequency === 'biweekly' ? { ...item, amount: Math.round((item.amount * 26 * 100) / 12) / 100 } : item,
  );
}

export type Expense = {
  id: string;
  date: ISODate;
  amount: number;
  /** Description of the purchase. */
  note: string;
  /** Where the money was spent (optional; missing on older entries). */
  location?: string;
  /**
   * Shown in lists but left out of every budget calculation
   * (for one-off large purchases outside the day-to-day budget).
   */
  excluded?: boolean;
  /**
   * Not day spending: its cost is split evenly from its own date through the end of its period
   * (earlier days are unaffected) and shown with the period's fixed expenses.
   * Ignored when `excluded` is set.
   */
  spread?: boolean;
};

/** How an expense affects the budget. */
export type ExpenseMode = 'daily' | 'spread' | 'excluded';

export function expenseMode(e: Pick<Expense, 'excluded' | 'spread'>): ExpenseMode {
  return e.excluded ? 'excluded' : e.spread ? 'spread' : 'daily';
}

/**
 * Something the user is saving up for. The goal half of each day's unspent money is divided
 * between open goals by `share`.
 */
export type Goal = {
  id: string;
  name: string;
  emoji: string;
  target: number;
  /** Optional date the user wants to reach the target by. */
  targetDate?: ISODate;
  /**
   * Current percent of the goal half this goal receives (0 pauses it); scaled if open goals don't
   * add up to 100. Past days use the shares recorded in `BudgetData.shareHistory`.
   */
  share: number;
  /** Goals only receive money from days on or after this date. */
  createdOn: ISODate;
  /** Once bought, the goal stops receiving money from this day on and keeps what it had. */
  purchasedOn?: ISODate;
  /**
   * Deleted by the user: hidden, and closed from this day on. It is kept so earlier days still
   * replay the same way; at the start of this day its money moves as `movedTo` says.
   */
  removedOn?: ISODate;
  /**
   * Where a removed goal's money went: goal id → weight. The money is split between those goals by
   * weight; whatever they can't hold (or all of it, when empty) goes to investments.
   */
  movedTo?: Record<string, number>;
};

/** A goal still shown as in progress (not bought, not removed). */
export const isActiveGoal = (g: Goal) => !g.purchasedOn && !g.removedOn;

export type ShareSnapshot = { from: ISODate; shares: Record<string, number> };

export type BudgetSettings = {
  /** Pay periods are always monthly and start on this day of the month (1–28). */
  monthStartDay: number;
};

export type BudgetData = {
  settings: BudgetSettings;
  incomes: LineItem[];
  fixedExpenses: LineItem[];
  expenses: Expense[];
  /** First day the user tracked spending. Earlier days never count for or against rewards. */
  startedOn: ISODate;
  /** Purchase goals, in display order. */
  goals: Goal[];
  /**
   * Every goal's share from `from` onward, oldest first; one entry per day shares changed.
   * Keeps share edits from rewriting how earlier days were split.
   */
  shareHistory: ShareSnapshot[];
  /** Start dates of months whose investment target was already celebrated. */
  celebratedMonths: ISODate[];
  /** Ids of goals whose completion was already celebrated. */
  celebratedGoals: string[];
};

export type Period = {
  start: ISODate;
  /** Last day of the period, inclusive. */
  end: ISODate;
  totalDays: number;
};

export type BudgetSummary = {
  period: Period;
  /** Days of the period that count (fewer than `period.totalDays` in the month tracking started). */
  activeDays: number;
  /** Income for the period (prorated in the month tracking started). */
  income: number;
  /** Fixed expenses for the period (prorated in the month tracking started), plus spread expenses in the period. */
  fixed: number;
  /** The part of `fixed` that comes from spread expenses in the period. */
  spread: number;
  /** Income minus fixed expenses: what is available for day-to-day spending. */
  discretionary: number;
  /** Even daily split of `discretionary` across the period's counted days. */
  baselineDaily: number;
  /** Today's standard budget: its even share of the period's spending money, ignoring rollover. */
  standardToday: number;
  /**
   * The part of today's budget carried over from earlier days: positive when they left money
   * unspent, negative when overspending took some away. `standardToday + rolledOver = dailyAllowance`.
   */
  rolledOver: number;
  spentBeforeToday: number;
  spentToday: number;
  /** Discretionary money not yet spent this period (may be negative). */
  remainingInPeriod: number;
  /** Days left in the period, counting today. */
  daysRemaining: number;
  /** Today's budget: what was left at the start of today, spread over the remaining days. */
  dailyAllowance: number;
  /** Today's budget minus what has been spent today. */
  leftToday: number;
  /** Tomorrow's budget if nothing more is spent today; null on the last day. */
  tomorrowAllowance: number | null;
};

/** The monthly pay period containing `today`, starting on `settings.monthStartDay`. */
export function getPeriod(today: ISODate, settings: BudgetSettings): Period {
  const day = settings.monthStartDay;
  const t = parseISODate(today);
  const monthOffset = t.getDate() >= day ? 0 : -1;
  const startDate = new Date(t.getFullYear(), t.getMonth() + monthOffset, day);
  const start = toISODate(startDate);
  const end = addDays(toISODate(new Date(startDate.getFullYear(), startDate.getMonth() + 1, day)), -1);
  return { start, end, totalDays: daysBetween(start, end) + 1 };
}

export function previousPeriod(period: Period, settings: BudgetSettings): Period {
  return getPeriod(addDays(period.start, -1), settings);
}

export function nextPeriod(period: Period, settings: BudgetSettings): Period {
  return getPeriod(addDays(period.end, 1), settings);
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

// ISO date strings compare correctly as strings.
const inPeriod = (e: Expense, period: Period) => e.date >= period.start && e.date <= period.end;

/**
 * Income, fixed expenses and what's left for spending in one period. Spread expenses dated inside
 * `period` are added to `fixed`.
 *
 * In the period where tracking started (`data.startedOn` after its first day), monthly income and
 * fixed expenses are prorated to the days from `startedOn` to the period's end, and only those
 * days (`activeStart` onward) get a budget. Periods before `startedOn` get nothing.
 */
export function periodTotals(data: BudgetData, period: Period) {
  const activeStart = data.startedOn > period.start ? data.startedOn : period.start;
  const activeDays = Math.max(daysBetween(activeStart, period.end) + 1, 0);
  const share = activeDays / period.totalDays;
  const monthlyIncome = sum(data.incomes.map((i) => i.amount));
  const monthlyFixed = sum(data.fixedExpenses.map((i) => i.amount));
  const income = monthlyIncome * share;
  const spread = sum(
    data.expenses.filter((e) => expenseMode(e) === 'spread' && inPeriod(e, period)).map((e) => e.amount),
  );
  const fixed = monthlyFixed * share + spread;
  return {
    income,
    fixed,
    spread,
    discretionary: income - fixed,
    activeStart,
    activeDays,
    /** True when only part of the period counts (the month tracking started). */
    prorated: activeDays < period.totalDays,
    monthlyIncome,
    monthlyFixed,
  };
}

/** Expenses that count as day-to-day spending and fall inside `period`. */
function countedIn(data: BudgetData, period: Period): Expense[] {
  return data.expenses.filter((e) => expenseMode(e) === 'daily' && inPeriod(e, period));
}

export function computeBudget(data: BudgetData, today: ISODate): BudgetSummary {
  const period = getPeriod(today, data.settings);
  const { income, fixed, spread, discretionary, activeDays } = periodTotals(data, period);

  const counted = countedIn(data, period);
  const spentBeforeToday = sum(counted.filter((e) => e.date < today).map((e) => e.amount));
  const spentToday = sum(counted.filter((e) => e.date === today).map((e) => e.amount));
  // Expenses dated after today (shouldn't normally exist) still count against the period.
  const spentAfterToday = sum(counted.filter((e) => e.date > today).map((e) => e.amount));

  const daysRemaining = daysBetween(today, period.end) + 1;
  const dailyAllowance = (discretionary - spentBeforeToday - spentAfterToday) / daysRemaining;
  const remainingInPeriod = discretionary - spentBeforeToday - spentToday - spentAfterToday;
  const standardToday = dailyBreakdown(data, period, today).find((d) => d.date === today)?.baseline ?? 0;

  return {
    period,
    activeDays,
    income,
    fixed,
    spread,
    discretionary,
    baselineDaily: activeDays > 0 ? discretionary / activeDays : 0,
    standardToday,
    rolledOver: dailyAllowance - standardToday,
    spentBeforeToday,
    spentToday,
    remainingInPeriod,
    daysRemaining,
    dailyAllowance,
    leftToday: dailyAllowance - spentToday,
    tomorrowAllowance: daysRemaining > 1 ? remainingInPeriod / (daysRemaining - 1) : null,
  };
}

export type DayStatus =
  /** Finished at or under that day's budget. */
  | 'saved'
  /** Finished over that day's budget. */
  | 'over'
  | 'today'
  | 'future'
  /** Before the user started tracking. */
  | 'untracked';

export type DayResult = {
  date: ISODate;
  /** That day's budget, as it stood at the start of the day. */
  allowance: number;
  /** Day-to-day spending that day (excluded and spread expenses left out). */
  spent: number;
  /** Every expense that day, excluded and spread ones included, oldest first. */
  expenses: Expense[];
  status: DayStatus;
  /**
   * That day's even share of the period's spending money (spread expenses taken out over the
   * days from their date to the period's end). Unlike `allowance`, it ignores rollover.
   */
  baseline: number;
  /**
   * `allowance − baseline`: the part of the day's budget carried over from earlier days in the
   * period (their unspent money spread over the days left), negative when they overspent.
   */
  rollover: number;
  /**
   * `baseline − spent`: what the day adds to savings (negative when overspending takes money
   * back). A period's nets add up to exactly what's left of its spending money, so rolled-over
   * money is never counted twice.
   */
  net: number;
};

/** One entry per day of `period`, oldest first, replaying how each day's budget evolved. */
export function dailyBreakdown(data: BudgetData, period: Period, today: ISODate): DayResult[] {
  const totals = periodTotals(data, period);
  const counted = countedIn(data, period);
  const spreads = data.expenses.filter((e) => expenseMode(e) === 'spread' && inPeriod(e, period));
  // Spending money before any spread expense; each one is taken out at the start of its own day,
  // so it lowers the budgets of that day and the rest of the period but never earlier days.
  let pool = totals.discretionary + totals.spread;
  // Days before tracking started get no money; the rest share it evenly.
  const evenBeforeSpreads = totals.activeDays > 0 ? pool / totals.activeDays : 0;
  let spreadPerDay = 0;
  const results: DayResult[] = [];
  let spentBefore = 0;

  for (let date = period.start; date <= period.end; date = addDays(date, 1)) {
    if (date < totals.activeStart) {
      // Before tracking started (nothing can be logged here: backdating moves `startedOn` back).
      const expenses = data.expenses.filter((e) => e.date === date);
      const status: DayStatus = date > today ? 'future' : date === today ? 'today' : 'untracked';
      results.push({ date, allowance: 0, spent: 0, expenses, status, baseline: 0, rollover: 0, net: 0 });
      continue;
    }
    const daysLeft = daysBetween(date, period.end) + 1;
    const spreadToday = sum(spreads.filter((e) => e.date === date).map((e) => e.amount));
    pool -= spreadToday;
    spreadPerDay += spreadToday / daysLeft;
    const allowance = (pool - spentBefore) / daysLeft;
    const baseline = evenBeforeSpreads - spreadPerDay;
    const spent = sum(counted.filter((e) => e.date === date).map((e) => e.amount));
    spentBefore += spent;

    let status: DayStatus;
    if (date > today) status = 'future';
    else if (date === today) status = 'today';
    else if (date < data.startedOn) status = 'untracked';
    // Half a cent of slack for float rounding; spending nothing always counts as a win.
    else status = spent === 0 || spent <= allowance + 0.005 ? 'saved' : 'over';

    results.push({
      date,
      allowance,
      spent,
      expenses: data.expenses.filter((e) => e.date === date),
      status,
      baseline,
      rollover: allowance - baseline,
      net: baseline - spent,
    });
  }
  return results;
}

// A plain number with "$" put in front. A currency formatter writes "US$" for phones set to a
// region outside the US, even with `currencyDisplay: 'narrowSymbol'`.
const cents = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

function dollars(value: number, digits: Intl.NumberFormat): string {
  return `${value < 0 ? '-' : ''}$${digits.format(Math.abs(value))}`;
}

export function formatMoney(value: number): string {
  // Avoid showing "-$0.00" for tiny negative float residue.
  return dollars(Math.abs(value) < 0.005 ? 0 : value, cents);
}

/** Money rounded to whole dollars, e.g. "$135". Rounds toward zero so it never overstates. */
export function formatWholeMoney(value: number): string {
  return dollars(Math.trunc(value), whole);
}

/** Parses user-entered money text ("12", "12.5", "$1,200.00"). Returns null if invalid. */
export function parseMoney(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, '');
  if (!/^\d*\.?\d*$/.test(cleaned) || cleaned === '' || cleaned === '.') return null;
  return Math.round(parseFloat(cleaned) * 100) / 100;
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
