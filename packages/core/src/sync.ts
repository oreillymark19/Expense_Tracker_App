// Sync decision for the one-document budget (ADR-0002). Pure: the apps do the fetching and saving.
import type { BudgetData } from './budget';
import type { ISODate } from './dates';

/** What the conflict prompt shows about one copy of the budget. */
export type CopySummary = {
  /** When the copy last changed (the server's `updated_at`), or null when unknown. */
  updatedAt: string | null;
  expenseCount: number;
  latestExpenseDate: ISODate | null;
};

/** No expenses, no goals, and empty income, fixed and variable lists in every recurring snapshot. */
export function isEmptyBudget(data: BudgetData): boolean {
  return (
    data.expenses.length === 0 &&
    data.goals.length === 0 &&
    data.recurring.every((s) => s.incomes.length === 0 && s.fixedExpenses.length === 0 && s.variableExpenses.length === 0)
  );
}

/** Number of expenses and latest expense date, for the conflict prompt. */
export function summarizeCopy(data: BudgetData, updatedAt?: string): CopySummary {
  let latestExpenseDate: ISODate | null = null;
  for (const e of data.expenses) if (latestExpenseDate === null || e.date > latestExpenseDate) latestExpenseDate = e.date;
  return { updatedAt: updatedAt ?? null, expenseCount: data.expenses.length, latestExpenseDate };
}

/** This device's copy: its data, the server revision it came from (none before first sync), unpushed changes. */
export type LocalCopy = { data: BudgetData; baseRevision: number | null; dirty: boolean };

/** The server's row, or null when the user has none yet. */
export type ServerCopy = { data: BudgetData; revision: number; updatedAt: string } | null;

export type SyncDecision =
  | { kind: 'nothing' }
  /** Create the server row from the local data at this revision. */
  | { kind: 'insert'; revision: 1 }
  /** Save the local data: `update ... set revision = revision where revision = baseRevision`. */
  | { kind: 'push'; baseRevision: number; revision: number }
  /** Replace the local data with the server's; it is now based on `revision` and clean. */
  | { kind: 'take-server'; data: BudgetData; revision: number }
  /**
   * Both copies changed: ask the user, never merge. Keeping this device's copy force-pushes it
   * (`update ... set revision = forcePushRevision where revision = serverRevision`); keeping the
   * other copy is the same as `take-server`.
   */
  | { kind: 'conflict'; local: CopySummary; server: CopySummary; serverRevision: number; forcePushRevision: number }
  /**
   * This device synced before, but the server row is gone (deleted or reset). Ask the user before
   * re-uploading; keeping this device's copy inserts it as revision 1.
   */
  | { kind: 'server-missing'; local: CopySummary };

/** What to do after fetching the server row: the decision table in the web-app-sync spec. */
export function decideSync(local: LocalCopy, server: ServerCopy): SyncDecision {
  if (server === null) {
    if (isEmptyBudget(local.data)) return { kind: 'nothing' };
    return local.baseRevision === null
      ? { kind: 'insert', revision: 1 }
      : { kind: 'server-missing', local: summarizeCopy(local.data) };
  }
  if (local.baseRevision === null) {
    if (isEmptyBudget(local.data)) return { kind: 'take-server', data: server.data, revision: server.revision };
    // An empty server copy (the web app creates one on first sign-in there) has nothing to lose.
    if (isEmptyBudget(server.data)) return { kind: 'push', baseRevision: server.revision, revision: server.revision + 1 };
    return conflict(local, server);
  }
  if (server.revision === local.baseRevision) {
    return local.dirty ? { kind: 'push', baseRevision: local.baseRevision, revision: local.baseRevision + 1 } : { kind: 'nothing' };
  }
  if (server.revision > local.baseRevision && !local.dirty) {
    return { kind: 'take-server', data: server.data, revision: server.revision };
  }
  // Newer server copy with local changes, or a server behind this copy's base (it was reset).
  return conflict(local, server);
}

function conflict(local: LocalCopy, server: NonNullable<ServerCopy>): SyncDecision {
  return {
    kind: 'conflict',
    local: summarizeCopy(local.data),
    server: summarizeCopy(server.data, server.updatedAt),
    serverRevision: server.revision,
    forcePushRevision: server.revision + 1,
  };
}
