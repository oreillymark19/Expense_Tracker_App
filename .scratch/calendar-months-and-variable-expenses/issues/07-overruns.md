# 07: Overruns

**What to build:** When a variable expense's assigned expenses go past its estimate in a month, the amount over is taken out of the days left in the month, starting with the day it happens: it lowers those days' daily budgets and nets by the same even amount, and never touches earlier days. Each later assigned expense to an overrun variable expense adds its full amount the same way from its own day. Today's ring shows the effect as negative rollover, and tomorrow's budget includes it. The Month tab gets a card showing, for each variable expense, its estimate, how much has been assigned, and what's left or how much it went over. Variable expenses never offset each other.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Budget math: Overrun, Daily budget, Net; user stories 27–30, 34–36, 53).

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] Daily budget for a day = what's left of discretionary money after earlier daily expenses and every overrun that began on or before that day, divided over the days left including that day. Rollover = daily budget − standard budget.
- [ ] A day's net = standard budget − daily expenses − its share of any overrun; the month's overrun shares add up to the total overrun.
- [ ] Under/over status compares daily expenses with the daily budget (which includes overrun); assigned expenses never count as daily spending.
- [ ] The current-month summary exposes per-variable-expense progress (estimate, assigned total, remaining or overrun), and the Month tab shows it for any month.
- [ ] Today's preview of the savings split uses today's net including its overrun share.
- [ ] Tests: crossing an estimate on a given day lowers that day and later days equally and leaves earlier days alone, in daily budgets and nets; a second assigned expense after the crossing adds its full amount from its own day; Groceries over and Gas under in the same month don't offset; an overrun can turn a later day over budget.
- [ ] `npm test`, `npx tsc --noEmit` and `npx expo lint` pass.
