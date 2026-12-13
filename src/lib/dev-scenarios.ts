/**
 * Sample data for the developer tools. Each scenario is built relative to the app's current date,
 * so it works the same whether or not the date is simulated.
 */
import { dailyBreakdown, emptyBudgetData, getPeriod, newId, type BudgetData, type Expense, type Goal } from './budget';
import { addDays, daysBetween, parseISODate, startOfMonth, type ISODate } from './dates';
import { INVESTMENT_RATE } from './savings';

export type ScenarioId = 'fresh' | 'three-weeks' | 'brink';

export const SCENARIOS: { id: ScenarioId; title: string; description: string }[] = [
  {
    id: 'fresh',
    title: 'Fresh budget',
    description: 'Income and bills set up, tracking starts today, no goals.',
  },
  {
    id: 'three-weeks',
    title: 'Three weeks in',
    description: 'Mixed spending with a few over-budget days, two goals (one unreachable by its date).',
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

/** Whether a scenario can be built on `today` (the date tools can move there first). */
export function scenarioAvailable(id: ScenarioId, today: ISODate): boolean {
  return id !== 'brink' || parseISODate(today).getDate() >= BRINK_FIRST_DAY;
}

export function buildScenario(id: ScenarioId, today: ISODate): BudgetData {
  if (id === 'fresh') return base(today);

  if (id === 'three-weeks') {
    // Tracking started three weeks ago, which may be in the previous month.
    const start = addDays(today, -21);
    const data = base(start);
    const pattern = [42, 18, 0, 135, 60, 25, 0, 88, 47, 12, 190, 30, 0, 55, 70, 22, 0, 64, 110, 35, 15, 48, 0, 52];
    const notes = ['Groceries', 'Coffee', '', 'Dinner out', 'Gas', 'Lunch', '', 'Groceries', 'Pharmacy', 'Snacks'];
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
