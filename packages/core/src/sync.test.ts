import { describe, expect, it } from 'vitest';
import { emptyBudgetData } from './budget';
import { decideSync, isEmptyBudget, summarizeCopy } from './sync';
import { expense, juneAt100PerDay } from './test-fixtures';

describe('isEmptyBudget', () => {
  it('is empty with no expenses, no goals and only empty snapshots', () => {
    const data = {
      ...emptyBudgetData('2026-06-01'),
      recurring: [{ from: '2026-06-01', incomes: [], fixedExpenses: [], variableExpenses: [] }],
    };
    expect(isEmptyBudget(data)).toBe(true);
  });

  it('is not empty once any snapshot has an item', () => {
    expect(isEmptyBudget(juneAt100PerDay())).toBe(false);
  });

  it('is not empty with an expense', () => {
    expect(isEmptyBudget({ ...emptyBudgetData('2026-06-01'), expenses: [expense('2026-06-02', 5)] })).toBe(false);
  });

  it('is not empty with a goal', () => {
    const goal = { id: 'bike', name: 'Bike', emoji: '🚲', target: 500, share: 100, createdOn: '2026-06-01' };
    expect(isEmptyBudget({ ...emptyBudgetData('2026-06-01'), goals: [goal] })).toBe(false);
  });
});

describe('summarizeCopy', () => {
  it('counts expenses and finds the latest expense date, whatever their order', () => {
    const data = juneAt100PerDay({
      expenses: [expense('2026-06-03', 10), expense('2026-06-20', 5), expense('2026-06-11', 7)],
    });
    expect(summarizeCopy(data, '2026-06-20T18:00:00Z')).toEqual({
      updatedAt: '2026-06-20T18:00:00Z',
      expenseCount: 3,
      latestExpenseDate: '2026-06-20',
    });
  });

  it('has no latest expense date or last change when there are none', () => {
    expect(summarizeCopy(juneAt100PerDay())).toEqual({ updatedAt: null, expenseCount: 0, latestExpenseDate: null });
  });
});

describe('decideSync', () => {
  const empty = emptyBudgetData('2026-06-01');
  const mine = juneAt100PerDay({ expenses: [expense('2026-06-05', 12)] });
  const theirs = juneAt100PerDay({ expenses: [expense('2026-06-02', 30), expense('2026-06-09', 4)] });
  const updatedAt = '2026-06-10T08:00:00Z';

  it('does nothing when there is no server row and the local budget is empty', () => {
    expect(decideSync({ data: empty, baseRevision: null, dirty: false }, null)).toEqual({ kind: 'nothing' });
  });

  it('inserts the local data as revision 1 when there is no server row and the local budget has data', () => {
    expect(decideSync({ data: mine, baseRevision: null, dirty: true }, null)).toEqual({ kind: 'insert', revision: 1 });
  });

  it('takes the server copy on first sign-in when the local budget is empty', () => {
    expect(decideSync({ data: empty, baseRevision: null, dirty: false }, { data: theirs, revision: 4, updatedAt })).toEqual({
      kind: 'take-server',
      data: theirs,
      revision: 4,
    });
  });

  /** The conflict for `mine` against `theirs` at server revision `revision`. */
  const conflictAt = (revision: number) => ({
    kind: 'conflict',
    local: { updatedAt: null, expenseCount: 1, latestExpenseDate: '2026-06-05' },
    server: { updatedAt, expenseCount: 2, latestExpenseDate: '2026-06-09' },
    serverRevision: revision,
    forcePushRevision: revision + 1,
  });

  it('is a conflict on first sign-in when both the server and the local budget have data', () => {
    expect(decideSync({ data: mine, baseRevision: null, dirty: false }, { data: theirs, revision: 4, updatedAt })).toEqual(
      conflictAt(4),
    );
  });

  it('pushes local changes made from the latest revision, as the next revision', () => {
    expect(decideSync({ data: mine, baseRevision: 4, dirty: true }, { data: theirs, revision: 4, updatedAt })).toEqual({
      kind: 'push',
      baseRevision: 4,
      revision: 5,
    });
  });

  it('does nothing when the local copy is clean and up to date', () => {
    expect(decideSync({ data: mine, baseRevision: 4, dirty: false }, { data: mine, revision: 4, updatedAt })).toEqual({
      kind: 'nothing',
    });
  });

  it('takes the server copy when another device saved and the local copy is clean', () => {
    expect(decideSync({ data: mine, baseRevision: 4, dirty: false }, { data: theirs, revision: 6, updatedAt })).toEqual({
      kind: 'take-server',
      data: theirs,
      revision: 6,
    });
  });

  it('is a conflict when another device saved and the local copy has unpushed changes', () => {
    expect(decideSync({ data: mine, baseRevision: 4, dirty: true }, { data: theirs, revision: 6, updatedAt })).toEqual(
      conflictAt(6),
    );
  });

  it.each([true, false])('is a conflict when the server revision is lower than the base (dirty: %s)', (dirty) => {
    expect(decideSync({ data: mine, baseRevision: 9, dirty }, { data: theirs, revision: 2, updatedAt })).toEqual(conflictAt(2));
  });

  it('pushes the local data over an empty server copy on first sign-in, instead of asking', () => {
    // The web app inserts an empty budget when the user signs in there first.
    expect(decideSync({ data: mine, baseRevision: null, dirty: false }, { data: empty, revision: 1, updatedAt })).toEqual({
      kind: 'push',
      baseRevision: 1,
      revision: 2,
    });
  });

  it.each([true, false])(
    'asks before re-uploading when the server row is gone after this device synced (dirty: %s)',
    (dirty) => {
      expect(decideSync({ data: mine, baseRevision: 9, dirty }, null)).toEqual({
        kind: 'server-missing',
        local: { updatedAt: null, expenseCount: 1, latestExpenseDate: '2026-06-05' },
      });
    },
  );

  it('does nothing when the server row is gone and the local budget is empty', () => {
    expect(decideSync({ data: empty, baseRevision: 9, dirty: false }, null)).toEqual({ kind: 'nothing' });
  });
});
