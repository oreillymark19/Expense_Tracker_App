import {
  dailyBreakdown,
  getPeriod,
  isActiveGoal,
  recurringFor,
  type BudgetData,
  type DayResult,
  type Goal,
  type Period,
  type ShareSnapshot,
} from './budget';
import { addDays, daysBetween, type ISODate } from './dates';

/** Each month, investments should reach this share of monthly income. */
export const INVESTMENT_RATE = 0.1;
/** Share of each day's net that always goes to (or comes from) investments; the rest is goals'. */
export const INVESTMENT_SHARE = 0.5;

export type MonthSavings = Period & {
  invested: number;
  /** 10% of that month's own income, scaled down for a first month that was only partly tracked. */
  target: number;
  reached: boolean;
  /** The month containing today (still collecting). */
  current: boolean;
  /** Current month only: the target can't be reached this month even if nothing more is spent. */
  outOfReach: boolean;
  /** Current month only: the most that could still be invested this month (spending nothing). */
  maxStillPossible: number;
};

export type GoalStatus =
  | 'complete'
  | 'on-track'
  /** Share is 0, so it receives nothing. */
  | 'paused'
  /** Can't be finished (by its target date, or at all) even if nothing more is spent. */
  | 'unreachable'
  /** Its target date has passed. */
  | 'overdue'
  | 'bought';

export type GoalProgress = {
  goal: Goal;
  funded: number;
  complete: boolean;
  status: GoalStatus;
  /** Days from today to `targetDate` (negative once it has passed); null without a date. */
  daysLeft: number | null;
  /** Average per day still needed to finish by `targetDate`; null without a date or when complete. */
  perDayNeeded: number | null;
  /** The most this goal can receive per day at current shares, if nothing is spent. */
  maxPerDay: number;
  /** Soonest it could be finished at `maxPerDay`; null when complete or it can't grow. */
  earliestDate: ISODate | null;
};

export type Savings = {
  /** All money moved to investments so far (including goal money no goal could take). */
  invested: number;
  /**
   * Money moved to investments in the current pay period only (finished days and anything moved
   * today). Starts again from zero each period, so one period's result never carries into the next.
   */
  periodInvested: number;
  /** Money moved into goals in the current pay period (negative if more was taken back out). */
  periodGoals: number;
  /** The current pay period. */
  period: Period;
  /** All money moved to goals so far (bought goals included), less what removed goals passed to investments. */
  goalFund: number;
  /** The current month's income. */
  monthlyIncome: number;
  /** Tracked months, oldest first; the last one is the current month. */
  months: MonthSavings[];
  currentMonth: MonthSavings;
  activeGoals: GoalProgress[];
  purchasedGoals: GoalProgress[];
  /** Sum of `share` over active goals, for showing whether shares add up to 100%. */
  shareTotal: number;
};

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const EPSILON = 0.005;

type ShareOf = (goal: Goal) => number;

/** Each goal's share on `date`: the latest snapshot from on or before it, else the goal's current share. */
function sharesOn(history: ShareSnapshot[], date: ISODate): ShareOf {
  let snapshot: ShareSnapshot | undefined;
  for (const s of history) if (s.from <= date) snapshot = s;
  return (goal) => snapshot?.shares[goal.id] ?? goal.share;
}

/** Whether `goal` exists on `date`: created, and not yet bought or removed. */
function isLive(goal: Goal, date: ISODate) {
  return (
    goal.createdOn <= date &&
    (!goal.purchasedOn || goal.purchasedOn > date) &&
    (!goal.removedOn || goal.removedOn > date)
  );
}

/** Whether `goal` can receive money on `date` (live, not paused, not full). */
function isOpen(goal: Goal, date: ISODate, funded: number, share: number) {
  return isLive(goal, date) && share > 0 && funded < goal.target - EPSILON;
}

/**
 * Divides `amount` between the goals open on `date` by their shares. A goal that fills up passes
 * the rest of its portion to the other open goals. Adds to `funded` and returns what no goal took.
 */
function fundGoals(goals: Goal[], shareOf: ShareOf, funded: Map<string, number>, date: ISODate, amount: number) {
  let rest = amount;
  // Each pass either places everything or fills at least one goal, so this ends.
  for (let pass = 0; pass <= goals.length && rest > 1e-9; pass++) {
    const open = goals.filter((g) => isOpen(g, date, funded.get(g.id)!, shareOf(g)));
    if (open.length === 0) break;
    const totalShare = sum(open.map(shareOf));
    let leftover = 0;
    for (const g of open) {
      const portion = (rest * shareOf(g)) / totalShare;
      const take = Math.min(portion, g.target - funded.get(g.id)!);
      funded.set(g.id, funded.get(g.id)! + take);
      leftover += portion - take;
    }
    rest = leftover;
  }
  return rest;
}

/**
 * Takes `amount` back out of the goals that could give it on `date` (created, not bought, not
 * paused, holding money), by their shares. Returns what the goals couldn't cover.
 */
function withdrawGoals(goals: Goal[], shareOf: ShareOf, funded: Map<string, number>, date: ISODate, amount: number) {
  let rest = amount;
  for (let pass = 0; pass <= goals.length && rest > 1e-9; pass++) {
    const holding = goals.filter((g) => isLive(g, date) && shareOf(g) > 0 && funded.get(g.id)! > 1e-9);
    if (holding.length === 0) break;
    const totalShare = sum(holding.map(shareOf));
    let leftover = 0;
    for (const g of holding) {
      const portion = (rest * shareOf(g)) / totalShare;
      const take = Math.min(portion, funded.get(g.id)!);
      funded.set(g.id, funded.get(g.id)! - take);
      leftover += portion - take;
    }
    rest = leftover;
  }
  return rest;
}

/**
 * Applies one day's `net` (positive or negative) and returns how it landed. A positive net is split
 * half to investments, half to the open goals; a negative one is taken back the same way. Whatever
 * the goals can't take (or give back) lands on investments.
 */
function applyNet(goals: Goal[], shareOf: ShareOf, funded: Map<string, number>, date: ISODate, net: number) {
  const goalPart = net * (1 - INVESTMENT_SHARE);
  const toGoals =
    net >= 0
      ? goalPart - fundGoals(goals, shareOf, funded, date, goalPart)
      : -(-goalPart - withdrawGoals(goals, shareOf, funded, date, -goalPart));
  return { invested: net - toGoals, goals: toGoals };
}

/**
 * Empties a removed goal on its `removedOn` day into the goals in its `movedTo`, by weight (a full
 * goal passes the rest of its part on). Returns what no goal took, which goes to investments.
 */
function moveRemovedGoal(goals: Goal[], funded: Map<string, number>, goal: Goal) {
  const amount = funded.get(goal.id)!;
  funded.set(goal.id, 0);
  const weights = goal.movedTo ?? {};
  const recipients = goals.filter((g) => g.id !== goal.id && (weights[g.id] ?? 0) > 0);
  return fundGoals(recipients, (g) => weights[g.id], funded, goal.removedOn!, amount);
}

/**
 * Replays every finished day (`computeRewards().history`, oldest first), applying each day's `net`
 * with that day's goal shares. Nothing here is stored.
 */
export function computeSavings(data: BudgetData, history: DayResult[], today: ISODate): Savings {
  const funded = new Map(data.goals.map((g) => [g.id, 0]));
  const investedByDay = new Map<ISODate, number>();
  const goalsByDay = new Map<ISODate, number>();
  const addTo = (map: Map<ISODate, number>, date: ISODate, value: number) => map.set(date, (map.get(date) ?? 0) + value);
  let invested = 0;
  let goalFund = 0;

  // Removed goals hand over their money at the start of their removal day (today's included).
  // A bought goal's money was spent, so removing it later moves nothing.
  const removals = data.goals
    .filter((g) => g.removedOn && g.removedOn <= today && !g.purchasedOn)
    .sort((a, b) => (a.removedOn! < b.removedOn! ? -1 : a.removedOn! > b.removedOn! ? 1 : 0));
  let nextRemoval = 0;
  const moveRemovedUntil = (date: ISODate) => {
    for (; nextRemoval < removals.length && removals[nextRemoval].removedOn! <= date; nextRemoval++) {
      const goal = removals[nextRemoval];
      const toInvestments = moveRemovedGoal(data.goals, funded, goal);
      addTo(investedByDay, goal.removedOn!, toInvestments);
      addTo(goalsByDay, goal.removedOn!, -toInvestments);
      invested += toInvestments;
      goalFund -= toInvestments;
    }
  };

  for (const day of history) {
    moveRemovedUntil(day.date);
    const split = applyNet(data.goals, sharesOn(data.shareHistory, day.date), funded, day.date, day.net);
    addTo(investedByDay, day.date, split.invested);
    addTo(goalsByDay, day.date, split.goals);
    invested += split.invested;
    goalFund += split.goals;
  }
  moveRemovedUntil(today);

  // Best case from here on: nothing more spent, so every day adds its full baseline less its share
  // of overruns so far (later days carry the same share as today).
  const period = getPeriod(today);
  const inPeriod = (byDay: Map<ISODate, number>) =>
    sum([...byDay].filter(([date]) => date >= period.start && date <= period.end).map(([, value]) => value));
  const periodInvested = inPeriod(investedByDay);
  const periodGoals = inPeriod(goalsByDay);
  const todayResult = dailyBreakdown(data, period, today).find((d) => d.date === today);
  const bestDailyNet = Math.max(todayResult ? todayResult.baseline - todayResult.overrun : 0, 0);
  const current = (g: Goal) => g.share;
  const openToday = data.goals.filter((g) => isOpen(g, today, funded.get(g.id)!, g.share));
  const openShare = sum(openToday.map(current));
  const investPerDay = bestDailyNet * (openToday.length > 0 ? INVESTMENT_SHARE : 1);

  const incomeOf = (date: ISODate) => sum(recurringFor(data, date).incomes.map((i) => i.amount));
  const months: MonthSavings[] = [];
  const currentStart = getPeriod(today).start;
  let month = getPeriod(data.startedOn < today ? data.startedOn : today);
  for (let i = 0; i < 120; i++) {
    const tracked = data.startedOn > month.start ? data.startedOn : month.start;
    const trackedShare = (daysBetween(tracked, month.end) + 1) / month.totalDays;
    const target = incomeOf(month.start) * INVESTMENT_RATE * trackedShare;
    let amount = 0;
    for (const [date, value] of investedByDay) if (date >= month.start && date <= month.end) amount += value;
    const isCurrent = month.start === currentStart;
    const reached = target > 0 && amount >= target - EPSILON;
    const maxStillPossible = isCurrent ? investPerDay * (daysBetween(today, month.end) + 1) : 0;
    months.push({
      ...month,
      invested: amount,
      target,
      reached,
      current: isCurrent,
      outOfReach: isCurrent && !reached && target > 0 && amount + maxStillPossible < target - EPSILON,
      maxStillPossible,
    });
    if (isCurrent) break;
    month = getPeriod(addDays(month.end, 1));
  }

  const progress = (goal: Goal): GoalProgress => {
    const amount = funded.get(goal.id)!;
    const complete = amount >= goal.target - EPSILON;
    const remaining = goal.target - amount;
    const isOpenToday = openToday.includes(goal);
    const maxPerDay = isOpenToday && openShare > 0 ? (bestDailyNet * (1 - INVESTMENT_SHARE) * goal.share) / openShare : 0;
    const daysLeft = goal.targetDate && !goal.purchasedOn ? daysBetween(today, goal.targetDate) : null;
    const perDayNeeded = daysLeft === null || complete ? null : remaining / Math.max(daysLeft, 1);
    const earliestDate =
      complete || maxPerDay <= 0 ? null : addDays(today, Math.max(Math.ceil(remaining / maxPerDay) - 1, 0));

    let status: GoalStatus;
    if (goal.purchasedOn) status = 'bought';
    else if (complete) status = 'complete';
    else if (goal.share <= 0) status = 'paused';
    else if (daysLeft !== null && daysLeft <= 0) status = 'overdue';
    // Today plus the days before the target date can still add money.
    else if (maxPerDay <= 0 || (daysLeft !== null && remaining > maxPerDay * daysLeft + EPSILON)) status = 'unreachable';
    else status = 'on-track';

    return { goal, funded: amount, complete, status, daysLeft, perDayNeeded, maxPerDay, earliestDate };
  };
  const active = data.goals.filter(isActiveGoal);

  return {
    invested,
    periodInvested,
    periodGoals,
    period,
    goalFund,
    monthlyIncome: incomeOf(today),
    months,
    currentMonth: months[months.length - 1],
    activeGoals: active.map(progress),
    purchasedGoals: data.goals.filter((g) => g.purchasedOn && !g.removedOn).map(progress),
    shareTotal: sum(active.map((g) => g.share)),
  };
}

/** How today's `net` so far would land if the day ended now (negative = taken back). */
export function previewSplit(data: BudgetData, savings: Savings, today: ISODate, net: number) {
  // Removed goals are empty and closed today; they only need an entry.
  const funded = new Map<string, number>(data.goals.map((g) => [g.id, 0]));
  for (const g of [...savings.activeGoals, ...savings.purchasedGoals]) funded.set(g.goal.id, g.funded);
  return applyNet(data.goals, (g) => g.share, funded, today, net);
}

export type Celebration =
  | { kind: 'month'; month: MonthSavings }
  | { kind: 'goal'; goal: GoalProgress };

/**
 * The next thing to celebrate: a reached month (current or previous) not yet in
 * `celebratedMonths`, else a newly finished goal not yet in `celebratedGoals`.
 */
export function nextCelebration(data: BudgetData, savings: Savings): Celebration | null {
  const month = savings.months
    .slice(-2)
    .reverse()
    .find((m) => m.reached && !data.celebratedMonths.includes(m.start));
  if (month) return { kind: 'month', month };
  const goal = savings.activeGoals.find((g) => g.complete && !data.celebratedGoals.includes(g.goal.id));
  return goal ? { kind: 'goal', goal } : null;
}

/** Whole-number shares that add up to 100, as even as possible. */
export function evenShares(count: number): number[] {
  const base = Math.floor(100 / count);
  return Array.from({ length: count }, (_, i) => base + (i < 100 - base * count ? 1 : 0));
}

/** Whole-number shares in the same proportions as `shares`, adding up to 100. All-paused (0) stays 0. */
export function rescaleShares(shares: number[]): number[] {
  const total = shares.reduce((a, b) => a + b, 0);
  if (total <= 0) return shares.map(() => 0);
  const scaled = shares.map((s) => Math.floor((s * 100) / total));
  // Hand the rounding remainder to the largest shares first.
  const order = shares.map((_, i) => i).sort((a, b) => shares[b] - shares[a]);
  for (let k = 0; k < 100 - scaled.reduce((a, b) => a + b, 0); k++) scaled[order[k % order.length]]++;
  return scaled;
}
