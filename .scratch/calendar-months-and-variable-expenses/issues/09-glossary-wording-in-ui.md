# 09: Glossary wording in the UI

**What to build:** The screens use the glossary's words, so one idea has one name: "Discretionary" instead of "Spending money", day statuses shown as "Under budget" / "Over budget" (never "saved" for a day), and "Excluded" instead of "Not counted (one-off purchases)". Only user-visible text changes; code identifiers are out of scope.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Wording; user stories 47, 56–57). Terms: `GLOSSARY.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] No screen says "Spending money"; the Budget and Month summaries say "Discretionary".
- [x] Day status labels and legends read "Under budget" and "Over budget"; "saved" is not used for a day's status anywhere in the UI.
- [x] Excluded expenses are labelled "Excluded" in the Month summary, and "excluded" wherever an expense's kind is shown.
- [x] Checked by hand on web: Today, Month, Rewards and Budget.
- [x] `npx tsc --noEmit` and `npx expo lint` pass.
