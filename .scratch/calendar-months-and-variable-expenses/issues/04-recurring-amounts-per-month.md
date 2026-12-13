# 04: Recurring amounts are recorded per month

**What to build:** Changing income or a fixed expense (adding, editing or deleting one) applies to the whole current month and every later month, while finished months keep the amounts they had (ADR-0001). Viewing a past month on the Month tab, and the rewards, savings and investment target replayed for it, use that month's own amounts.

Recurring items are stored as month snapshots: entries, oldest first, each with the 1st of the month it takes effect from and the full recurring lists for that month onward (the same pattern as goal share history). Items keep stable ids across snapshots. Every recurring change goes through one update path in the state context, which replaces the current month's snapshot or adds one copied from the previous lists.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Recurring amounts are recorded per month; user stories 37–44).

**Blocked by:** 03

**Status:** ready-for-agent

- [x] Income and fixed expenses are stored as month snapshots; the Budget tab edits the current month's lists through a single update path.
- [x] A month's amounts are those of the latest snapshot on or before it; months before the first snapshot use the first one; months after the latest use the latest.
- [x] Two edits in the same month produce one snapshot for that month, not two.
- [x] Each month's investment target is 10% of that month's own income, prorated in the first month.
- [x] Tests: a raise this month changes every day of this month and leaves last month's daily budgets, nets, investments and target unchanged; a fixed expense added this month doesn't exist last month; one deleted this month still exists last month.
- [x] CLAUDE.md describes the snapshot rule and that recurring changes must go through the update path.
- [x] `npm test`, `npx tsc --noEmit` and `npx expo lint` pass.
