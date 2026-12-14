import { addDays, daysBetween, endOfMonth, startOfMonth, type ISODate } from './dates';

/**
 * A recurring income, fixed expense or variable expense. `amount` is per month (for a variable
 * expense, its estimate).
 */
export type LineItem = {
  id: string;
  name: string;
  amount: number;
};

export type Expense = {
  id: string;
  date: ISODate;
  amount: number;
  /** Description of the purchase. */
  note: string;
  /** Where the money was spent (optional). */
  location?: string;
  /**
   * Shown in lists but left out of every budget calculation
   * (for one-off large purchases outside the day-to-day budget). Wins over `assignedTo`.
   */
  excluded?: boolean;
  /**
   * Id of the variable expense this expense is drawn from instead of its day's budget. Ignored
   * (the expense counts as daily) when the expense's month has no such variable expense.
   */
  assignedTo?: string;
};

/** How an expense affects the budget. */
export type ExpenseKind = 'daily' | 'assigned' | 'excluded';

/** What an expense counts toward. All budget math must go through this. */
export function expenseKind(data: BudgetData, e: Expense): ExpenseKind {
  if (e.excluded) return 'excluded';
  if (e.assignedTo && recurringFor(data, e.date).variableExpenses.some((v) => v.id === e.assignedTo)) {
    return 'assigned';
  }
  return 'daily';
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

/** The recurring items for a month: per-month amounts. */
export type RecurringLists = {
  incomes: LineItem[];
  fixedExpenses: LineItem[];
  /** Costs certain to happen each month but varying in amount, budgeted by a monthly estimate. */
  variableExpenses: LineItem[];
};

/**
 * The full recurring lists for the month starting `from` (always a 1st) and every later month,
 * until the next snapshot. Items keep their ids across snapshots.
 */
export type RecurringSnapshot = RecurringLists & { from: ISODate };

export type BudgetData = {
  /**
   * Income, fixed expenses and variable expenses by month, oldest first, at most one per month.
   * A change applies to the whole current month and later ones, so finished months keep their own
   * amounts (ADR-0001). Change them only through `updateRecurring`.
   */
  recurring: RecurringSnapshot[];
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

/** No income, expenses or goals yet, with tracking starting on `startedOn`. */
export function emptyBudgetData(startedOn: ISODate): BudgetData {
  return {
    recurring: [],
    expenses: [],
    startedOn,
    goals: [],
    shareHistory: [],
    celebratedMonths: [],
    celebratedGoals: [],
  };
}

const NO_RECURRING: RecurringLists = { incomes: [], fixedExpenses: [], variableExpenses: [] };

/**
 * The recurring lists in effect for the month containing `date`: the latest snapshot from on or
 * before that month. Months before the first snapshot use the first one.
 */
export function recurringFor(data: BudgetData, date: ISODate): RecurringLists {
  const month = startOfMonth(date);
  let found = data.recurring[0] ?? NO_RECURRING;
  for (const snapshot of data.recurring) if (snapshot.from <= month) found = snapshot;
  return found;
}

const hasItems = (lists: RecurringLists) => Object.values(lists).some((items) => items.length > 0);

/**
 * The one update path for income, fixed and variable expenses. Applies `change` to the recurring
 * lists of the month containing `today`, for that whole month and every later one up to the next
 * snapshot (none in normal use). Replaces that month's snapshot, or adds one copied from the lists
 * in effect, so there is at most one per month.
 *
 * Setting up a budget from nothing (no recurring items and no expenses) starts tracking `today`,
 * so the first month is prorated from the day setup began.
 */
export function updateRecurring(
  data: BudgetData,
  today: ISODate,
  change: (lists: RecurringLists) => RecurringLists,
): BudgetData {
  const from = startOfMonth(today);
  const before = recurringFor(data, today);
  const lists = change(before);
  const recurring = [...data.recurring.filter((s) => s.from !== from), { ...lists, from }];
  const setUp = !hasItems(before) && data.expenses.length === 0 && hasItems(lists);
  return {
    ...data,
    recurring: recurring.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)),
    startedOn: setUp ? today : data.startedOn,
  };
}

/** The fields that decide what an expense counts toward. */
export type ExpenseAssignment = Pick<Expense, 'excluded' | 'assignedTo'>;

/**
 * One choice of what an expense counts toward. `key` is `'daily'`, `'excluded'` or a variable
 * expense id.
 */
export type ExpenseChoice = { key: string; label: string; kind: ExpenseKind; fields: ExpenseAssignment };

/** Daily, then each variable expense in the month containing `date`, then Excluded. */
export function expenseChoices(data: BudgetData, date: ISODate): ExpenseChoice[] {
  return [
    { key: 'daily', label: 'Daily', kind: 'daily', fields: {} },
    ...recurringFor(data, date).variableExpenses.map(
      (v): ExpenseChoice => ({ key: v.id, label: v.name, kind: 'assigned', fields: { assignedTo: v.id } }),
    ),
    { key: 'excluded', label: 'Excluded', kind: 'excluded', fields: { excluded: true } },
  ];
}

/** The `ExpenseChoice` key an expense currently counts toward. */
export function expenseChoiceKey(data: BudgetData, e: Expense): string {
  const kind = expenseKind(data, e);
  return kind === 'assigned' ? e.assignedTo! : kind;
}

/**
 * Removes a recurring item from the current month on (earlier months keep it). Deleting a variable
 * expense also turns expenses assigned to it, dated this month or later, into daily expenses.
 */
export function removeRecurringItem(
  data: BudgetData,
  today: ISODate,
  kind: keyof RecurringLists,
  id: string,
): BudgetData {
  const next = updateRecurring(data, today, (lists) => ({ ...lists, [kind]: lists[kind].filter((i) => i.id !== id) }));
  if (kind !== 'variableExpenses') return next;
  const from = startOfMonth(today);
  return {
    ...next,
    expenses: next.expenses.map((e) => {
      if (e.assignedTo !== id || e.date < from) return e;
      const { assignedTo: _, ...rest } = e;
      return rest;
    }),
  };
}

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
  /** Fixed expenses for the period (prorated in the month tracking started). */
  fixed: number;
  /** Variable expense estimates for the period (prorated in the month tracking started). */
  variable: number;
  /** Income minus fixed expenses and variable expense estimates: what is available for day-to-day spending. */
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
  /** Each of this month's variable expenses: estimate, assigned so far, and what's left. */
  variables: VariableProgress[];
};

/** How a variable expense is tracking in one month. */
export type VariableProgress = {
  id: string;
  name: string;
  /** The month's estimate (prorated in the month tracking started). */
  estimate: number;
  /** Total of the expenses assigned to it in the month. */
  assigned: number;
  /** `estimate − assigned`: what's left, or minus the overrun once it is over. */
  left: number;
};

/** The calendar month containing `date`, from its 1st to its last day. */
export function getPeriod(date: ISODate): Period {
  const start = startOfMonth(date);
  const end = endOfMonth(date);
  return { start, end, totalDays: daysBetween(start, end) + 1 };
}

export function previousPeriod(period: Period): Period {
  return getPeriod(addDays(period.start, -1));
}

export function nextPeriod(period: Period): Period {
  return getPeriod(addDays(period.end, 1));
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

// ISO date strings compare correctly as strings.
const inPeriod = (e: Expense, period: Period) => e.date >= period.start && e.date <= period.end;

/**
 * Income, fixed expenses, variable expense estimates and what's left for spending in one period.
 *
 * All three are the month's own (`recurringFor`). In the period where tracking started
 * (`data.startedOn` after its first day), they are prorated to the days from `startedOn` to the
 * period's end, and only those days (`activeStart` onward) get a budget. Periods before
 * `startedOn` get nothing.
 */
export function periodTotals(data: BudgetData, period: Period) {
  const activeStart = data.startedOn > period.start ? data.startedOn : period.start;
  const activeDays = Math.max(daysBetween(activeStart, period.end) + 1, 0);
  const share = activeDays / period.totalDays;
  const { incomes, fixedExpenses, variableExpenses } = recurringFor(data, period.start);
  const monthlyIncome = sum(incomes.map((i) => i.amount));
  const monthlyFixed = sum(fixedExpenses.map((i) => i.amount));
  const monthlyVariable = sum(variableExpenses.map((i) => i.amount));
  const income = monthlyIncome * share;
  const fixed = monthlyFixed * share;
  const variable = monthlyVariable * share;
  return {
    income,
    fixed,
    variable,
    discretionary: income - fixed - variable,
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
  return data.expenses.filter((e) => inPeriod(e, period) && expenseKind(data, e) === 'daily');
}

/** Each variable expense in `period`'s snapshot with its estimate and assigned expenses. */
function variablesIn(data: BudgetData, period: Period) {
  const { activeDays } = periodTotals(data, period);
  const share = activeDays / period.totalDays;
  const assigned = data.expenses.filter((e) => inPeriod(e, period) && expenseKind(data, e) === 'assigned');
  return recurringFor(data, period.start).variableExpenses.map((v) => ({
    item: v,
    estimate: v.amount * share,
    expenses: assigned.filter((e) => e.assignedTo === v.id),
  }));
}

/** Estimate, assigned total and what's left for each variable expense in `period`. */
export function variableProgress(data: BudgetData, period: Period): VariableProgress[] {
  return variablesIn(data, period).map(({ item, estimate, expenses }) => {
    const assigned = sum(expenses.map((e) => e.amount));
    return { id: item.id, name: item.name, estimate, assigned, left: estimate - assigned };
  });
}

/**
 * New overrun by day: replaying each variable expense's assigned expenses in date order, the day
 * its running total first passes the estimate adds the amount over it, and every later day adds
 * its assigned expenses in full. Each variable expense stands alone; none offsets another.
 */
function newOverruns(data: BudgetData, period: Period): Map<ISODate, number> {
  const byDay = new Map<ISODate, number>();
  for (const { estimate, expenses } of variablesIn(data, period)) {
    let total = 0;
    for (const e of [...expenses].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
      // Only the part above both the estimate and what was already spent is new overrun.
      const alreadyCounted = Math.max(total, estimate);
      total += e.amount;
      const over = Math.max(total - alreadyCounted, 0);
      if (over > 0) byDay.set(e.date, (byDay.get(e.date) ?? 0) + over);
    }
  }
  return byDay;
}

export function computeBudget(data: BudgetData, today: ISODate): BudgetSummary {
  const period = getPeriod(today);
  const { income, fixed, variable, discretionary, activeDays } = periodTotals(data, period);

  const counted = countedIn(data, period);
  const spentBeforeToday = sum(counted.filter((e) => e.date < today).map((e) => e.amount));
  const spentToday = sum(counted.filter((e) => e.date === today).map((e) => e.amount));
  // Expenses dated after today (shouldn't normally exist) still count against the period.
  const spentAfterToday = sum(counted.filter((e) => e.date > today).map((e) => e.amount));

  // Today's budget loses every overrun that began on or before today; what's left of the month
  // loses all of them, later-dated ones included.
  const overruns = [...newOverruns(data, period)];
  const overrunSoFar = sum(overruns.filter(([date]) => date <= today).map(([, amount]) => amount));
  const overrunTotal = sum(overruns.map(([, amount]) => amount));

  const daysRemaining = daysBetween(today, period.end) + 1;
  const dailyAllowance = (discretionary - spentBeforeToday - spentAfterToday - overrunSoFar) / daysRemaining;
  const remainingInPeriod = discretionary - spentBeforeToday - spentToday - spentAfterToday - overrunTotal;
  const standardToday = dailyBreakdown(data, period, today).find((d) => d.date === today)?.baseline ?? 0;

  return {
    period,
    activeDays,
    income,
    fixed,
    variable,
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
    variables: variableProgress(data, period),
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
  /** Daily expenses that day (assigned and excluded expenses left out). */
  spent: number;
  /** Every expense that day, assigned and excluded ones included, oldest first. */
  expenses: Expense[];
  status: DayStatus;
  /** That day's standard budget: its even share of discretionary money, ignoring rollover. */
  baseline: number;
  /**
   * `allowance − baseline`: the part of the day's budget carried over from earlier days in the
   * period (their unspent money divided over the days left), negative when they overspent or a
   * variable expense overran.
   */
  rollover: number;
  /**
   * The day's share of overruns: each overrun is split evenly from the day it happened to the end
   * of the period. A period's shares add up to its total overrun.
   */
  overrun: number;
  /**
   * On the last day of a finished period only: the sum of every variable expense's unspent
   * estimate, added to that day's net. 0 on every other day and while the period is running.
   */
  underrun: number;
  /**
   * `baseline − spent − overrun + underrun`: what the day adds to savings (negative when overspending takes money
   * back). A period's nets add up to exactly what's left of its spending money, so rolled-over
   * money is never counted twice.
   */
  net: number;
};

/** One entry per day of `period`, oldest first, replaying how each day's budget evolved. */
export function dailyBreakdown(data: BudgetData, period: Period, today: ISODate): DayResult[] {
  const totals = periodTotals(data, period);
  const counted = countedIn(data, period);
  // Days before tracking started get no money; the rest share it evenly.
  const baseline = totals.activeDays > 0 ? totals.discretionary / totals.activeDays : 0;
  const overruns = newOverruns(data, period);
  // Once the period is over, what each variable expense left unspent becomes savings on its last
  // day. Each one stands alone: an overrun elsewhere doesn't reduce it.
  const finished = period.end < today;
  const periodUnderrun = finished ? sum(variableProgress(data, period).map((v) => Math.max(v.left, 0))) : 0;
  const results: DayResult[] = [];
  let spentBefore = 0;
  /** Overruns that began on or before the current day. */
  let overrunSoFar = 0;
  /** The current day's share of them. */
  let overrunShare = 0;

  for (let date = period.start; date <= period.end; date = addDays(date, 1)) {
    if (date < totals.activeStart) {
      // Before tracking started (nothing can be logged here: backdating moves `startedOn` back).
      const expenses = data.expenses.filter((e) => e.date === date);
      const status: DayStatus = date > today ? 'future' : date === today ? 'today' : 'untracked';
      results.push({
        date,
        allowance: 0,
        spent: 0,
        expenses,
        status,
        baseline: 0,
        rollover: 0,
        overrun: 0,
        underrun: 0,
        net: 0,
      });
      continue;
    }
    const daysLeft = daysBetween(date, period.end) + 1;
    // A new overrun is split evenly over this day and the rest of the period.
    const newOverrun = overruns.get(date) ?? 0;
    overrunSoFar += newOverrun;
    overrunShare += newOverrun / daysLeft;
    const allowance = (totals.discretionary - spentBefore - overrunSoFar) / daysLeft;
    const spent = sum(counted.filter((e) => e.date === date).map((e) => e.amount));
    spentBefore += spent;

    let status: DayStatus;
    if (date > today) status = 'future';
    else if (date === today) status = 'today';
    else if (date < data.startedOn) status = 'untracked';
    // Half a cent of slack for float rounding; spending nothing always counts as a win.
    else status = spent === 0 || spent <= allowance + 0.005 ? 'saved' : 'over';

    const dayUnderrun = date === period.end ? periodUnderrun : 0;
    results.push({
      date,
      allowance,
      spent,
      expenses: data.expenses.filter((e) => e.date === date),
      status,
      baseline,
      rollover: allowance - baseline,
      overrun: overrunShare,
      underrun: dayUnderrun,
      net: baseline - spent - overrunShare + dayUnderrun,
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
