/**
 * Sample data for the developer tools. Each scenario is built relative to the app's current date,
 * so it works the same whether or not the date is simulated.
 */
import { dailyBreakdown, emptyBudgetData, formatWholeMoney, getPeriod, newId, previousPeriod, type BudgetData, type Expense, type Goal } from './budget';
import { addDays, daysBetween, parseISODate, startOfMonth, type ISODate } from './dates';
import { INVESTMENT_RATE } from './savings';

export type ScenarioId = 'fresh' | 'three-weeks' | 'variable-months' | 'income-change' | 'brink';

const OLD_INCOME = 3600;
const NEW_INCOME = 4200;

export const SCENARIOS: { id: ScenarioId; title: string; description: string }[] = [
  {
    id: 'fresh',
    title: 'Fresh budget',
    description: 'Income, bills and variable expense estimates set up, tracking starts today, no goals.',
  },
  {
    id: 'three-weeks',
    title: 'Three weeks in',
    description: 'Mixed spending with a few over-budget days, two goals (one unreachable by its date).',
  },
  {
    id: 'variable-months',
    title: 'Variable expenses',
    description: 'Groceries and gas estimates since last month: groceries went over last month, gas stayed under. This month is in progress. Needs the 3rd of the month or later.',
  },
  {
    id: 'income-change',
    title: 'Income change',
    description: `Tracking since three months ago; income rose from ${formatWholeMoney(OLD_INCOME)} to ${formatWholeMoney(NEW_INCOME)} last month, so earlier months keep the old amount.`,
  },
  {
    id: 'brink',
    title: 'On the brink',
    description: 'Tomorrow finishes a goal and reaches the monthly investment target. Tap “Next day” with $0 spending. Needs the 12th of the month or later.',
  },
];

const INCOME = 4000;

function base(startedOn: ISODate): BudgetData {
  return {
    ...emptyBudgetData(startedOn),
    recurring: [
      {
        from: startOfMonth(startedOn),
        incomes: [{ id: newId(), name: 'Paycheck', amount: INCOME }],
        fixedExpenses: [
          { id: newId(), name: 'Rent', amount: 1400 },
          { id: newId(), name: 'Utilities & phone', amount: 250 },
        ],
        variableExpenses: [],
      },
    ],
  };
}

const GROCERIES = { id: 'groceries', name: 'Groceries', amount: 500 };
const GAS = { id: 'gas', name: 'Gas', amount: 150 };

/** Groceries and gas, budgeted by monthly estimates. */
function withVariableExpenses(data: BudgetData): BudgetData {
  return {
    ...data,
    recurring: data.recurring.map((s) => ({ ...s, variableExpenses: [GROCERIES, GAS] })),
  };
}

const DAILY_PATTERN = [44, 16, 0, 128, 30, 62, 0, 24, 96, 10, 0, 52, 140, 18];
const DAILY_NOTES = ['Lunch', 'Coffee', '', 'Dinner out', 'Snacks', 'Pharmacy', '', 'Coffee', 'Movie', 'Bus fare'];

/** Daily expenses on each day from `from` up to (not including) `until`. */
function dailyExpenses(from: ISODate, until: ISODate): Expense[] {
  const out: Expense[] = [];
  for (let date = from, i = 0; date < until; date = addDays(date, 1), i++) {
    const amount = DAILY_PATTERN[i % DAILY_PATTERN.length];
    if (amount > 0) out.push(expense(date, amount, DAILY_NOTES[i % DAILY_NOTES.length]));
  }
  return out;
}

function expense(date: ISODate, amount: number, note: string, extra?: Partial<Expense>): Expense {
  return { id: newId(), date, amount: Math.round(amount * 100) / 100, note, location: '', ...extra };
}

function goal(fields: Omit<Goal, 'id'>): Goal {
  return { id: newId(), ...fields };
}

/** Goals plus one share snapshot from their creation date, as the app would have recorded it. */
function withGoals(data: BudgetData, goals: Goal[], from: ISODate): BudgetData {
  return {
    ...data,
    goals,
    shareHistory: [{ from, shares: Object.fromEntries(goals.map((g) => [g.id, g.share])) }],
  };
}

/**
 * 'brink' starts tracking on the 1st and needs enough finished days this month for half of their
 * standard budgets to cover the month's investment target: from the 12th on.
 */
const BRINK_FIRST_DAY = 12;

/** 'variable-months' logs this month's first groceries on the 1st and gas on the 2nd. */
const VARIABLE_MONTHS_FIRST_DAY = 3;

/** Whether a scenario can be built on `today` (the date tools can move there first). */
export function scenarioAvailable(id: ScenarioId, today: ISODate): boolean {
  const day = parseISODate(today).getDate();
  if (id === 'brink') return day >= BRINK_FIRST_DAY;
  if (id === 'variable-months') return day >= VARIABLE_MONTHS_FIRST_DAY;
  return true;
}

export function buildScenario(id: ScenarioId, today: ISODate): BudgetData {
  if (id === 'fresh') return withVariableExpenses(base(today));

  if (id === 'variable-months') {
    // Tracking started on the 1st of last month, so last month is finished and fully tracked.
    const thisMonth = getPeriod(today).start;
    const start = previousPeriod(getPeriod(today)).start;
    const data = withVariableExpenses(base(start));
    const onDay = (month: ISODate, day: number) => addDays(month, day - 1);
    const groceries = (date: ISODate, amount: number) => expense(date, amount, GROCERIES.name, { assignedTo: GROCERIES.id });
    const gas = (date: ISODate, amount: number) => expense(date, amount, GAS.name, { assignedTo: GAS.id });
    data.expenses.push(
      ...dailyExpenses(start, today),
      // Last month: $560 of groceries against a $500 estimate (a $60 overrun on the 26th) and $85
      // of gas against $150 (a $65 underrun added to the last day).
      groceries(onDay(start, 4), 120),
      groceries(onDay(start, 11), 135),
      groceries(onDay(start, 18), 140),
      groceries(onDay(start, 26), 165),
      gas(onDay(start, 6), 45),
      gas(onDay(start, 20), 40),
      expense(onDay(start, 14), 450, 'New phone', { excluded: true }),
    );
    // This month so far: a grocery run each week and a tank of gas every two weeks.
    for (let date = thisMonth; date < today; date = addDays(date, 7)) data.expenses.push(groceries(date, 115));
    for (let date = onDay(thisMonth, 2); date < today; date = addDays(date, 14)) data.expenses.push(gas(date, 42));
    return withGoals(
      data,
      [goal({ name: 'Camping gear', emoji: '⛺', target: 400, share: 100, createdOn: start })],
      start,
    );
  }

  if (id === 'income-change') {
    // Three full months back, with a raise from the 1st of last month.
    const lastMonth = previousPeriod(getPeriod(today));
    const start = previousPeriod(previousPeriod(lastMonth)).start;
    const data = base(start);
    const [first] = data.recurring;
    data.recurring = [
      { ...first, incomes: [{ ...first.incomes[0], amount: OLD_INCOME }] },
      { ...first, from: lastMonth.start, incomes: [{ ...first.incomes[0], amount: NEW_INCOME }] },
    ];
    data.expenses.push(...dailyExpenses(start, today));
    return withGoals(
      data,
      [goal({ name: 'Emergency fund', emoji: '🛟', target: 1500, share: 100, createdOn: start })],
      start,
    );
  }

  if (id === 'three-weeks') {
    // Tracking started three weeks ago, which may be in the previous month.
    const start = addDays(today, -21);
    const data = base(start);
    const pattern = [42, 18, 0, 135, 60, 25, 0, 88, 47, 12, 190, 30, 0, 55, 70, 22, 0, 64, 110, 35, 15, 48, 0, 52];
    const notes = ['Takeout', 'Coffee', '', 'Dinner out', 'Parking', 'Lunch', '', 'Hardware store', 'Pharmacy', 'Snacks'];
    for (let date = start, i = 0; date < today; date = addDays(date, 1), i++) {
      const amount = pattern[i % pattern.length];
      if (amount > 0) data.expenses.push(expense(date, amount, notes[i % notes.length] || 'Shopping'));
    }
    data.expenses.push(expense(addDays(start, 9), 600, 'New laptop', { excluded: true }));
    return withGoals(
      data,
      [
        goal({ name: 'Headphones', emoji: '🎧', target: 250, share: 60, createdOn: start }),
        goal({ name: 'Trip to Japan', emoji: '✈️', target: 3000, share: 40, createdOn: start, targetDate: addDays(today, 30) }),
      ],
      start,
    );
  }

  // 'brink': spending tuned so investments and a goal both sit just below their targets.
  const period = getPeriod(today);
  const start = period.start;
  const daysAgo = daysBetween(start, today);
  const data = base(start);
  const baseline = dailyBreakdown(data, period, today)[0].baseline;
  const target = INCOME * INVESTMENT_RATE;
  // Each finished day adds (baseline − spent): half to investments, half to the one goal.
  const margin = baseline / 4;
  const perDayNet = (2 * (target - margin)) / daysAgo;
  const spend = baseline - perDayNet;
  for (let date = start; date < today; date = addDays(date, 1)) {
    data.expenses.push(expense(date, spend, 'Everyday spending'));
  }
  // Recompute what was actually saved after rounding to cents, then set the goal just above it.
  const saved = dailyBreakdown(data, period, today)
    .filter((d) => d.date < today)
    .reduce((sum, d) => sum + d.net, 0);
  return withGoals(
    data,
    [goal({ name: 'New bike', emoji: '🚲', target: Math.ceil(saved / 2 + margin), share: 100, createdOn: start })],
    start,
  );
}
