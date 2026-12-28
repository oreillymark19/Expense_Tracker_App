import { describe, expect, it } from 'vitest';

import { computeRewards } from './rewards';
import { expense, juneAt100PerDay } from './test-fixtures';

// June 2026: a $100 standard budget each day. June 1 spends $50 (under), June 2 spends $300
// (over a ~$101.72 daily budget), June 3 spends $10 (under). Nets: +50, −200, +90.
const data = juneAt100PerDay({
  expenses: [expense('2026-06-01', 50), expense('2026-06-02', 300), expense('2026-06-03', 10)],
});

describe('rewards', () => {
  it('counts the under-budget days', () => {
    expect(computeRewards(data, '2026-06-04').savingDays).toBe(2);
  });

  it('breaks the streak on an over-budget day', () => {
    const rewards = computeRewards(data, '2026-06-04');

    expect(rewards.currentStreak).toBe(1);
    expect(rewards.bestStreak).toBe(1);
  });

  it("adds up every finished day's net", () => {
    expect(computeRewards(data, '2026-06-04').totalNet).toBe(-60);
  });
});
