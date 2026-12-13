# 05: Variable expenses on the Budget tab

**What to build:** The Budget tab has a "Variable expenses" list beside income and fixed expenses, where the user adds, edits and deletes costs like Groceries with an estimated monthly amount. Estimates are taken out of discretionary money from the first day of the month, so the standard budget stays the same on every tracked day. They are prorated in the first month and recorded per month like the other recurring items. The Budget tab's month summary shows Income, Fixed expenses, Variable expenses and Discretionary.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Variable expenses; Budget math; user stories 9–17).

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] Variable expenses (name + estimated monthly amount) can be added, edited and deleted on the Budget tab, shown separately from fixed expenses.
- [ ] They are part of the month snapshots and go through the same update path as income and fixed expenses.
- [ ] Discretionary = income − fixed expenses − variable expense estimates, each prorated in the first month.
- [ ] Adding the first income, fixed expense or variable expense while all three lists and the expenses are empty moves the tracking start to today.
- [ ] Tests: discretionary and standard budget with estimates; standard budget equal on every tracked day; first-month proration of estimates; an estimate added this month doesn't affect last month.
- [ ] `npm test`, `npx tsc --noEmit` and `npx expo lint` pass.
