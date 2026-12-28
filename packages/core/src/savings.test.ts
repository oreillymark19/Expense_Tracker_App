import { describe, expect, it } from 'vitest';

import type { BudgetData, Goal } from './budget';
import type { ISODate } from './dates';
import { computeRewards } from './rewards';
import { computeSavings } from './savings';
import { expense, juneWithGoals } from './test-fixtures';

// June 2026: a $100 standard budget each day.
const bike: Goal = { id: 'bike', name: 'Bike', emoji: '🚲', target: 1000, share: 100, createdOn: '2026-06-01' };

function savingsOn(data: BudgetData, today: ISODate) {
  return computeSavings(data, computeRewards(data, today).history, today);
}

describe('savings', () => {
  it('splits a positive net half to investments and half to goals', () => {
    // June 1 spends $40 of its $100: a $60 net.
    const savings = savingsOn(juneWithGoals([bike], [expense('2026-06-01', 40)]), '2026-06-02');

    expect(savings.invested).toBe(30);
    expect(savings.goalFund).toBe(30);
    expect(savings.activeGoals[0].funded).toBe(30);
  });

  it('takes a negative net back half from investments and half from goals', () => {
    // June 1 nets +$100; June 2 spends $160, a −$60 net: $50 − $30 left in each.
    const savings = savingsOn(juneWithGoals([bike], [expense('2026-06-02', 160)]), '2026-06-03');

    expect(savings.invested).toBe(20);
    expect(savings.activeGoals[0].funded).toBe(20);
  });

  it('sends the goal half to investments when no goal is funded', () => {
    const savings = savingsOn(juneWithGoals([], [expense('2026-06-01', 40)]), '2026-06-02');

    expect(savings.invested).toBe(60);
    expect(savings.goalFund).toBe(0);
  });

  it('counts only the current month in the investments shown', () => {
    // All 30 June days spend nothing: a $3,000 net. The bike fills at $1,000, so its other $500
    // goes to investments too: $2,000 invested. July 1 is today, so the month shown starts at $0.
    const savings = savingsOn(juneWithGoals([bike]), '2026-07-01');

    expect(savings.invested).toBe(2000);
    expect(savings.activeGoals[0].funded).toBe(1000);
    expect(savings.periodInvested).toBe(0);
  });

  it('groups investments by calendar month, each identified by its 1st', () => {
    // June's 30 days invest $2,000 (see above); July 1 to 3 is the current month so far.
    const savings = savingsOn(juneWithGoals([bike]), '2026-07-04');

    expect(savings.months.map((m) => [m.start, m.end])).toEqual([
      ['2026-06-01', '2026-06-30'],
      ['2026-07-01', '2026-07-31'],
    ]);
    expect(savings.months[0].invested).toBe(2000);
  });
});
