# 10: Dev scenarios and CLAUDE.md for the new model

**What to build:** The developer can load realistic data for the new model from the Budget tab's developer tools, and CLAUDE.md describes the app as it now works, so future agents don't work from the old model.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Storage: dev scenarios; Documentation; user stories 60–61).

**Blocked by:** 08, 09

**Status:** ready-for-agent

- [ ] A dev scenario with variable expenses, an overrun on one and an underrun on another across a finished month, plus a current month in progress.
- [ ] A dev scenario with an income change partway through the history, so past months visibly keep their old amounts.
- [ ] Every scenario loads and the four tabs render without errors on web.
- [ ] CLAUDE.md describes calendar months, variable expenses, assigned expenses, overruns, underruns, month snapshots of recurring amounts and the fresh storage format, using the glossary's terms, and no longer mentions spread expenses or the month start day.
- [ ] `npm test`, `npx tsc --noEmit` and `npx expo lint` pass.
