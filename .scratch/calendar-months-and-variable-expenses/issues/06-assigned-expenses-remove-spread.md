# 06: Assign expenses to variable expenses; remove spread

**What to build:** When logging or editing an expense, the user chooses Daily (the default), one of the variable expenses that exist in the expense's month, or Excluded. An assigned expense is drawn from its variable expense's estimate: while within the estimate it leaves daily budgets, nets and under/over status unchanged. The Month tab shows what each expense is assigned to, or that it is excluded. The old "spread" kind is removed from the data, the math and the UI. Deleting a variable expense turns this month's (and later) expenses assigned to it into daily expenses, while past months' assigned expenses stay as they were.

Overruns are not handled yet (ticket 07): until then, assigned spending past an estimate has no effect.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Variable expenses and assigned expenses; user stories 18–26, 45–46, 49).

**Blocked by:** 05

**Status:** ready-for-agent

- [x] An expense can reference the variable expense it is assigned to; the spread flag no longer exists anywhere.
- [x] The expense kind is daily, assigned or excluded; excluded wins; an assignment to a variable expense missing from the expense's month counts as daily. All budget math goes through this.
- [x] The add/edit sheet offers Daily / the month's variable expenses / Excluded, and the variable expense options follow the expense's date.
- [x] The Month tab's expense list shows each expense's assignment or excluded state; the spread summary row is gone.
- [x] Deleting a variable expense clears assignments on expenses in the current month and later, in the same update; earlier months are untouched.
- [x] Tests: assigned within estimate changes nothing for daily budgets, nets or statuses; excluded never counts; dangling assignment counts as daily; deleting a variable expense changes this month's assigned expenses into daily ones and leaves last month's numbers identical.
- [x] Dev scenarios that used spread expenses are updated.
- [x] `npm test`, `npx tsc --noEmit` and `npx expo lint` pass.
