# 03: Calendar months

**What to build:** Every month runs from the 1st to its last calendar day. The month start-day setting, and the Budget tab card that edits it, are gone. The app calls the unit "Month" everywhere the user sees it: the tab (native and web), the Month tab's title and "Current month" / "Past month" subtitle, and the Rewards "This month" card.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Months; user stories 1–8).

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] The month containing any date is that date's calendar month; previous and next month step by whole calendar months, including across a year boundary.
- [ ] The start-day setting no longer exists in the data, the math or the UI. The "Started tracking on" stepper remains.
- [ ] Savings months are the same calendar months, identified by their 1st.
- [ ] The tab is labelled "Month" in both the native and web tab definitions; the screen title is "Month"; Rewards says "This month".
- [ ] Tests: a date mid-month, on the 1st and on the last day; February in a leap and a non-leap year; previous/next across December/January; standard budget divides by the month's own number of days.
- [ ] Dev scenarios still load (updated for the removed setting).
- [ ] `npm test`, `npx tsc --noEmit` and `npx expo lint` pass.
