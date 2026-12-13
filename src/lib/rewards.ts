import { dailyBreakdown, getPeriod, nextPeriod, type BudgetData, type DayResult } from './budget';
import type { ISODate } from './dates';

export type Rewards = {
  /** Consecutive under-budget days ending yesterday. */
  currentStreak: number;
  bestStreak: number;
  savingDays: number;
  /** Sum of every finished day's `net` (what all days together added to savings). */
  totalNet: number;
  /** Completed (tracked) days, oldest first. */
  history: DayResult[];
};

/** At most this many periods are replayed (≈ 10 years of monthly periods). */
const MAX_PERIODS = 130;

export function computeRewards(data: BudgetData, today: ISODate): Rewards {
  const history: DayResult[] = [];

  let period = getPeriod(data.startedOn, data.settings);
  for (let i = 0; i < MAX_PERIODS && period.start <= today; i++) {
    const days = dailyBreakdown(data, period, today);
    const completed = days.filter((d) => d.status === 'saved' || d.status === 'over');
    history.push(...completed);

    period = nextPeriod(period, data.settings);
  }

  let run = 0;
  let bestStreak = 0;
  for (const day of history) {
    run = day.status === 'saved' ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }
  const currentStreak = run;

  return {
    currentStreak,
    bestStreak,
    savingDays: history.filter((d) => d.status === 'saved').length,
    totalNet: history.reduce((sum, d) => sum + d.net, 0),
    history,
  };
}
