# 08: Underruns

**What to build:** When a month has finished, each variable expense that came in under its estimate adds the unspent part to that month's savings: the total underrun is added to the net of the month's last day, so it reaches investments and goals through the normal split. Nothing is added while the month is still running, and the last day's under/over status doesn't change.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Budget math: Underrun, Check; Savings and rewards; user stories 31–33, 54).

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] For a finished month, each variable expense's positive (estimate − assigned total) is added to the last day's net; a running month gets no underrun.
- [ ] The underrun is split between investments and goals by the existing rules, and counts toward that month (not the next) in Rewards' "This month" figures and month celebrations.
- [ ] The last day's under/over status is unaffected by the underrun.
- [ ] Tests: underrun appears only once the month is finished; it is split half to investments and half to funded goals; sum check: for a finished month with daily expenses, an overrun on one variable expense and an underrun on another, the nets plus underruns equal discretionary − daily expenses − total overrun + total underrun.
- [ ] `npm test`, `npx tsc --noEmit` and `npx expo lint` pass.
