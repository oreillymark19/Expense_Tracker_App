# 01: Add Vitest and characterization tests for current budget math

**What to build:** A developer can run `npm test` and get a fast, green run of tests that pin down how the budget math behaves today, so every later ticket changes the math on top of a safety net. Tests go through one seam only: the pure budget functions (current-month summary, day-by-day breakdown, rewards, savings), given a plain data fixture and a "today" date, checking only what they return.

Part of the spec: `.scratch/calendar-months-and-variable-expenses/spec.md` (Testing Decisions).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] Vitest is installed as a dev dependency and `npm test` runs it once (not in watch mode).
- [x] The budget library still has no React Native imports and runs under Vitest without mocks.
- [x] Tests cover, through the public functions only: discretionary money and standard budget for a simple month; daily budget and rollover after an under-budget day and after an over-budget day; a day's net; under/over status, including "nothing spent counts as under"; excluded expenses never counting; first-month proration and untracked days before the tracking start; a positive and a negative net split between investments and goals.
- [x] No test imports a private helper or asserts on intermediate values.
- [x] CLAUDE.md's Commands section lists `npm test`, and its note about having no test runner is updated.
- [x] `npm test`, `npx tsc --noEmit` and `npx expo lint` pass.
