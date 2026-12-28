import { describe, expect, it } from 'vitest';

import {
  addExpense,
  addGoal,
  addLineItem,
  markMonthCelebrated,
  purchaseGoal,
  removeGoal,
  setGoalShare,
  updateExpense,
} from './actions';
import { type BudgetData, computeBudget, type Goal } from './budget';
import type { ISODate } from './dates';
import { computeRewards } from './rewards';
import { computeSavings } from './savings';
import { expense, juneAt100PerDay, juneWithGoals } from './test-fixtures';

const bike: Goal = { id: 'bike', name: 'Bike', emoji: '🚲', target: 1000, share: 50, createdOn: '2026-06-01' };
const car: Goal = { id: 'car', name: 'Car', emoji: '🚗', target: 1000, share: 50, createdOn: '2026-06-01' };

function fundedOn(data: BudgetData, today: ISODate): Record<string, number> {
  const savings = computeSavings(data, computeRewards(data, today).history, today);
  return Object.fromEntries(savings.activeGoals.map((g) => [g.goal.id, g.funded]));
}

describe('expense actions', () => {
  it('moves the start of tracking back to a backdated expense', () => {
    // Tracking starts June 11 (June prorated to $2,000, $100 a day). Backdating a $50 expense
    // to June 1 starts tracking then: all of June's $3,000, less the $50, over the 20 days
    // from today (June 11) to June 30 = $147.50.
    const data = addExpense(juneAt100PerDay({ startedOn: '2026-06-11' }), '2026-06-11', {
      date: '2026-06-01',
      amount: 50,
      note: '',
    });

    expect(data.startedOn).toBe('2026-06-01');
    expect(computeBudget(data, '2026-06-11').dailyAllowance).toBe(147.5);
  });

  it('moves the start of tracking back when an expense is redated before it', () => {
    const data = updateExpense(
      juneAt100PerDay({ startedOn: '2026-06-11', expenses: [expense('2026-06-12', 50, { id: 'coffee' })] }),
      '2026-06-12',
      'coffee',
      { date: '2026-06-01', amount: 50, note: '' },
    );

    expect(data.startedOn).toBe('2026-06-01');
    expect(data.expenses).toEqual([{ id: 'coffee', date: '2026-06-01', amount: 50, note: '' }]);
  });
});

describe('recurring actions', () => {
  it('adds a recurring item from the current month on, leaving finished months as they were', () => {
    // A $310 bonus added on July 10 gives July $3,310 to spend; June keeps its $3,000.
    const data = addLineItem(juneAt100PerDay(), '2026-07-10', 'incomes', { name: 'Bonus', amount: 310 });

    expect(computeBudget(data, '2026-07-10').discretionary).toBe(3310);
    expect(computeBudget(data, '2026-06-15').discretionary).toBe(3000);
  });
});

describe('goal actions', () => {
  it('applies a share change from today on, leaving earlier days split as they were', () => {
    // Nothing is spent, so each day nets $100 and $50 goes to goals. June 1 and 2 split it
    // 50/50 ($50 each in all). On June 3 the bike takes every share: June 3's $50 goes to it.
    let data = juneWithGoals([bike, car]);
    data = setGoalShare(data, '2026-06-03', 'car', 0);
    data = setGoalShare(data, '2026-06-03', 'bike', 100);

    expect(fundedOn(data, '2026-06-04')).toEqual({ bike: 100, car: 50 });
  });

  it('rescales the other goals to 100% when one is bought', () => {
    // Bike 50%, car and boat 25% each. June 1 and 2 put $50 a day into goals: bike $50, car and
    // boat $25 each. Buying the bike on June 3 makes car and boat 50% each: $25 more each.
    const boat: Goal = { ...car, id: 'boat', name: 'Boat' };
    let data = juneWithGoals([bike, { ...car, share: 25 }, { ...boat, share: 25 }]);
    data = purchaseGoal(data, '2026-06-03', 'bike');

    expect(data.goals.map((g) => [g.id, g.share])).toEqual([
      ['bike', 50],
      ['car', 50],
      ['boat', 50],
    ]);
    expect(fundedOn(data, '2026-06-04')).toMatchObject({ car: 50, boat: 50 });
  });

  it('adds a goal from today, splitting the goal half evenly', () => {
    // The bike alone gets June 1 and 2's $50 a day ($100). From June 3 bike and car share it.
    let data = juneWithGoals([{ ...bike, share: 100 }]);
    data = addGoal(data, '2026-06-03', { name: 'Car', emoji: '🚗', target: 1000 });

    expect(data.goals.map((g) => [g.name, g.share, g.createdOn])).toEqual([
      ['Bike', 50, '2026-06-01'],
      ['Car', 50, '2026-06-03'],
    ]);
    expect(Object.values(fundedOn(data, '2026-06-04'))).toEqual([125, 25]);
  });

  it("moves a removed goal's money into the goals the user picked", () => {
    // June 1 and 2 give bike and car $50 each. Removing the car on June 3 moves its $50 into
    // the bike, which then takes all of June 3's $50: $150.
    const data = removeGoal(juneWithGoals([bike, car]), '2026-06-03', 'car', { bike: 1 });

    expect(data.goals.find((g) => g.id === 'car')).toMatchObject({ removedOn: '2026-06-03', movedTo: { bike: 1 } });
    expect(fundedOn(data, '2026-06-04')).toEqual({ bike: 150 });
  });
});

describe('celebration actions', () => {
  it('records a celebrated month once', () => {
    let data = juneAt100PerDay();
    data = markMonthCelebrated(data, '2026-07-02', '2026-06-01');
    data = markMonthCelebrated(data, '2026-07-02', '2026-06-01');

    expect(data.celebratedMonths).toEqual(['2026-06-01']);
  });
});
