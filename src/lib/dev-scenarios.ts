/**
 * Sample data for the developer tools. Each scenario is built relative to the app's current date,
 * so it works the same whether or not the date is simulated.
 */
import { dailyBreakdown, getPeriod, newId, type BudgetData, type Expense, type Goal } from './budget';
import { addDays, parseISODate, type ISODate } from './dates';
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
    description: 'Tomorrow finishes a goal and reaches the monthly investment target. Tap “Next day” with $0 spending.',
  },
];

const INCOME = 4000;

function base(startedOn: ISODate, monthStartDay: number): BudgetData {
  return {
    settings: { monthStartDay },
    incomes: [{ id: newId(), name: 'Paycheck', amount: INCOME }],
    fixedExpenses: [
      { id: newId(), name: 'Rent', amount: 1400 },
      { id: newId(), name: 'Utilities & phone', amount: 250 },
    ],
    expenses: [],
    startedOn,
    goals: [],
    shareHistory: [],
    celebratedMonths: [],
    celebratedGoals: [],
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

/** A month start day (1–28) `daysAgo` days before `today`, moving further back past the 28th. */
function monthStartAbout(today: ISODate, daysAgo: number) {
  for (let k = daysAgo; k < daysAgo + 10; k++) {
    const date = addDays(today, -k);
    const day = parseISODate(date).getDate();
    if (day <= 28) return { start: date, day, daysAgo: k };
  }
  throw new Error('unreachable');
}

export function buildScenario(id: ScenarioId, today: ISODate): BudgetData {
  if (id === 'fresh') return base(today, 1);

  if (id === 'three-weeks') {
    const { start, day } = monthStartAbout(today, 21);
    const data = base(start, day);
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
  const { start, day, daysAgo } = monthStartAbout(today, 15);
  const data = base(start, day);
  const period = getPeriod(start, data.settings);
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
