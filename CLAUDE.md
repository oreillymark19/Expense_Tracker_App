# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this app is

A daily-budget expense tracker (Expo SDK 58, Expo Router, React 19 with the React Compiler enabled). Everything is monthly: the user enters monthly income, fixed expenses and variable expense estimates, and everything is budgeted by calendar month, always from the 1st to the last day, with no other period lengths or start days. The app shows how much can be spent **today**. Money not spent on one day rolls over, shared evenly between the remaining days of the month. Domain terms are defined in `GLOSSARY.md`; code still calls a month a `Period`.

## Layout

npm workspaces (`package-lock.json` at the root; use `npx`), per ADR-0003:

- `packages/core` (`@budget/core`): the budget math (`budget`, `dates`, `rewards`, `savings`, `actions`, `backup`, `stored-data`, `spreadsheet`, `monthly-spending`, `dev-scenarios`, test fixtures and every test). Plain TypeScript with no React, React Native, Expo or DOM imports: its `tsconfig` has no DOM lib, and `purity.test.ts` fails if a core file imports anything but its own files (tests may also import `vitest` and `node:` built-ins). Everything is re-exported from `src/index.ts`; apps import from `@budget/core`, never from a file path.
- `apps/mobile`: the Expo app. Keeps `storage*.ts`, the context, screens and components. `@/` still points at `apps/mobile/src/`.

Metro needs no config for the workspace: Expo detects it (SDK 52+), and `@budget/core` is consumed as TypeScript source (its `main` is `src/index.ts`), so there is no build step.

## Commands

```bash
# from the repo root
npm install                    # installs every workspace
npm start                      # Expo dev server, run in apps/mobile (npm start -- --clear to reset the cache)
npm test                       # Vitest, single run (runs in packages/core)
npm run typecheck              # npx tsc --noEmit in every workspace

# from apps/mobile (never `npx expo start` at the root: the root has no app, so Metro
# fails with "Unable to resolve module ../../App" from expo/AppEntry.js)
npx expo start                 # dev server: scan the QR code with Expo Go
npx tsc --noEmit               # typecheck the app
npx expo lint                  # lint
npx expo install <package>     # add an Expo-related dependency to the app
npx expo-doctor                # also catches duplicate React / React Native copies

# from packages/core
npx vitest                     # watch mode
npx tsc --noEmit               # typecheck core
```

Tests use Vitest and sit next to the code in `packages/core/src` as `*.test.ts`. They go through one seam: the pure budget functions (`computeBudget`, `dailyBreakdown`, `computeRewards`, `computeSavings`), given a `BudgetData` fixture and a `today` date, asserting only on what they return. Data actions (`actions.ts`) are tested the same way: apply one to a fixture, then assert on the returned data or on those functions' results, with expected values worked out by hand. The React context, storage and screens are checked by hand. Core being plain TypeScript is what lets Vitest run it without mocks. Keep it that way: anything that needs React Native or the DOM belongs in an app.

## Architecture

**Budget math, `packages/core/src/budget.ts`.** `computeBudget(data, today)` is a pure function and the single source of truth for every number on screen:
- Line item `amount`s are per month (a variable expense's is its estimate). `discretionary = income − fixed − variable`, so estimates are set aside from the 1st and every tracked day has the same standard budget.
- **Recurring amounts are recorded per month (ADR-0001).** Income, fixed expenses and variable expenses (recurring costs that vary, such as groceries, budgeted by a monthly estimate) live in `data.recurring`: month snapshots, oldest first, at most one per month, each with `from` (the 1st of the month it takes effect) and the full `incomes` / `fixedExpenses` / `variableExpenses` lists for that month onward. `recurringFor(data, date)` gives a month's lists: the latest snapshot on or before that month, or the first snapshot for months before it. Items keep their ids across snapshots. Every recurring change must go through `updateRecurring` (the `addLineItem` / `updateLineItem` actions in `actions.ts`, or `removeRecurringItem` for deletions, through `removeLineItem`), which replaces the current month's snapshot or adds one copied from the previous lists, so a change applies to the whole current month and every later month, and finished months keep their amounts. A mid-month change still rewrites the earlier days of the current month. Screens read the current month's lists as `recurring` from `useBudget()`.
- `dailyAllowance = (discretionary − daily spending before today − overruns so far) / days remaining including today`. Spending already in the period automatically lowers or raises later days.
- **First month is prorated.** In the period containing `startedOn`, `periodTotals` scales that month's own income, fixed expenses and variable expense estimates by `activeDays / totalDays` (days from `startedOn` to the period's end), and `dailyBreakdown` gives days before `activeStart` no money (allowance/baseline/net 0, untracked). Daily averages divide by `activeDays`, never `totalDays`. Adding the first income, fixed or variable expense while the current month's lists and expenses are all empty resets `startedOn` to today (inside `updateRecurring`), so setting up mid-month starts the proration from that day. The user can also move it with the "Started tracking on" stepper on the Budget tab (`setStartedOn`), limited to the current month, up to today and never past the earliest logged expense (an expense before `startedOn` would silently stop counting).
- `getPeriod(date)` returns the calendar month containing `date` (1st to last day); `previousPeriod` / `nextPeriod` step by whole months. There are no settings.
- Every expense is one of three kinds, given by `expenseKind(data, e)`: `daily` (counts against its day's budget), `assigned` (`assignedTo` names a variable expense, and its cost is drawn from that estimate instead of a day's budget) or `excluded` (`excluded: true`, a one-off big purchase that is listed but never counts). `excluded` wins over an assignment, and an assignment to a variable expense missing from the expense's month counts as `daily`. All math must go through `expenseKind` (daily spending is filtered by `countedIn`); never read the two fields directly for math (`removeRecurringItem` edits `assignedTo` as data). Assigned expenses never count as daily spending: within its estimate a variable expense changes nothing. The add/edit sheet and the Month tab's expense chips offer `expenseChoices(data, date)`: Daily, that month's variable expenses, Excluded.
- Deleting a variable expense goes through `removeRecurringItem`, which in the same update turns expenses assigned to it, dated this month or later, into daily expenses. Earlier months keep their assignments, which still resolve against those months' snapshots.
- `dailyBreakdown(data, period, today)` replays a period day by day, giving each day's budget (`allowance`), counted spending, and a status of saved, over, today, future, or untracked. The Month tab, rewards and savings all use it.
- **Overruns.** `newOverruns` replays each variable expense's assigned expenses in date order: the day the running total first passes the (prorated) estimate adds the amount over it, and every later assigned expense adds its full amount. Each new overrun is split evenly over its day and the rest of the month: it lowers those days' daily budgets and nets (`DayResult.overrun` is a day's share; a month's shares add up to its total overrun), never earlier days'. Variable expenses never offset each other. A day's under/over status compares its daily spending with its daily budget, which already includes overruns. `variableProgress(data, period)` (also `BudgetSummary.variables`) gives each variable expense's estimate, assigned total and `left` (negative once over); the Month tab shows it.
- **Underruns.** Once a month has finished (its last day is before today), each variable expense's unspent estimate (`max(left, 0)`, each on its own) is added to the month's last day as `DayResult.underrun` and included in its net, so it reaches investments and goals through the normal split and counts toward that month. A running month gets none, and the underrun never changes the last day's under/over status. A finished month's nets add up to discretionary − daily spending − overruns + underruns.
- Each day also gets a `baseline` (its standard budget): its even share of the period's discretionary money, ignoring rollover. Its `net = baseline − spent − overrun (+ underrun on a finished month's last day)` is what the day adds to savings; it is negative when overspending or an overrun takes money back. A period's nets add up to exactly what's left of its spending money, so nothing is counted twice.
- `rollover = allowance − baseline` is the part of a day's budget carried over from earlier days in the period (negative after overspending or an overrun). `BudgetSummary.standardToday` / `rolledOver` give the same split for today; Today and the Month tab's day cards show it.

**Rewards, `packages/core/src/rewards.ts`.** `computeRewards` replays every period from `data.startedOn` to today. From that it derives streaks, days under budget and `totalNet`. There is no XP, levels or badges; none of it is stored, so editing or excluding a past expense changes rewards retroactively.
- A day counts as "saved" if spending was at or under that day's budget, or nothing was spent.
- A day can be "saved" (within its rolled-over budget) yet have a negative `net`, because rolled-over money was already counted as saved.
- Days before `startedOn` count as untracked and never affect rewards.

**Savings, `packages/core/src/savings.ts`.** `computeSavings(data, rewards.history, today)` replays every finished day, oldest first. Like rewards, nothing is stored.
- Each day's `net` is applied with `applyNet`. A positive net goes half to investments; the other half is divided between the goals open that day, by that day's shares, scaled if they don't add up to 100. A negative net is taken back the same way: half from investments, half from goals that hold money (not bought ones). Whatever goals can't take or give lands on investments, so totals can go negative.
- `Goal.share` is the current share. Past days use `data.shareHistory`, dated snapshots that take effect from their `from` day. Every share change in `actions.ts` (add, remove, buy, set share, split evenly) goes through `updateGoals` there, which records today's snapshot, so changing shares never rewrites earlier days. Any new action that changes shares must use it.
- A goal is open from its `createdOn`, while it is under target, has `share > 0`, and is before its `purchasedOn` and `removedOn`.
- Deleting a goal never drops it from `data.goals`: `removeGoal` sets `removedOn` (today) and `movedTo` (goal id → weight, chosen by the user in `RemoveGoalPanel`), so earlier days replay unchanged. At the start of `removedOn`, `computeSavings` moves its balance into the `movedTo` goals by weight; what they can't hold, or all of it when `movedTo` is empty, goes to investments and counts toward that month. Removing a bought goal moves nothing. Use `isActiveGoal` for "shown as in progress". Because openness is checked per day, adding a goal never moves past investment money.
- A full goal passes the rest of its portion to the other open goals. Whatever no goal can take, including everything on days with no open goals, goes to investments.
- `previewSplit` applies the same rule to today's net so far.
- The investment total shown to the user is `periodInvested`: only the current month, starting from $0 each month (the Rewards "This month" card also uses `periodGoals`). Goal balances are not reset; they carry across months. `invested` / `goalFund` stay as all-time figures for the math.
- Reachability assumes nothing more is spent, so each remaining day adds its full baseline less today's overrun share. `GoalProgress.status` is `unreachable` when a goal can't make its target date at its current share, or can't grow at all; otherwise it is `overdue`, `paused` or `on-track`. The current month's `outOfReach` flag works the same way for the investment target.
- Savings months are the same calendar months (`getPeriod`), identified by their 1st. Each month's investment target is `INVESTMENT_RATE` (10%) of that month's own income (from its snapshot), reduced for a first month that was only partly tracked.
- `apps/mobile/src/components/savings-celebration.tsx` is mounted in the root layout. It shows confetti and fires an `expo-haptics` success haptic for whatever `nextCelebration` returns: a reached month (current or previous) not in `data.celebratedMonths`, else a finished goal not in `data.celebratedGoals`.

**Dates, `packages/core/src/dates.ts`.** All dates are local-time `YYYY-MM-DD` strings (`ISODate`), compared with plain string comparison. Use these helpers (`addDays`, `daysBetween`, which is DST-safe, `startOfMonth`, `endOfMonth`) rather than raw `Date` arithmetic.

**Data actions, `packages/core/src/actions.ts`.** Every change to `BudgetData` is a plain function `(data, today, ...args) => BudgetData` here (`addExpense`, `updateExpense`, `addLineItem`, `addGoal`, `purchaseGoal`, `markMonthCelebrated` and the rest), so both apps share the rules: backdating an expense before `startedOn` moves `startedOn` back, recurring changes go through `updateRecurring`, share changes through `updateGoals` (with `withEvenShares` / `withRescaledShares`). `newId()` is the id source. A new mutation belongs here, not in an app.

**State, `apps/mobile/src/state/budget-context.tsx`.**
- One `BudgetProvider`, mounted in `apps/mobile/src/app/_layout.tsx`, holds all data (`BudgetData`: recurring month snapshots, expenses, goals and their history). It holds no data rules: each `useBudget()` action is `setData((d) => action(d, today, ...))` with the core action of the same name.
- Screens read state through `useBudget()`, which also exposes `summary` (the `computeBudget` result) and `today`.
- `today` is refreshed whenever the app returns to the foreground and every 60 s, so the day rolls over without a restart.
- In development, `today` is the real date plus `dayOffset`, persisted under `dev-day-offset-v1`. Outside `__DEV__` the offset is always 0. Anything date-based must use `today` from the context, never `todayISO()` directly.
- All data is saved as one JSON blob under the key `budget-data-v6`, which never changes. The app has a real user, so data saved by any earlier version must keep loading. The saved form lives in `packages/core/src/stored-data.ts`: `serializeData` writes `{ version: DATA_VERSION, data }`, and `parseData` upgrades older versions through `MIGRATIONS` and checks the shape (a bare `BudgetData` from before versioning reads as version 1). **To change `BudgetData`'s shape, append a migration to `MIGRATIONS`** (never edit or remove one; `DATA_VERSION` follows) and test it with data in the old shape. Never move to a new key. If saved data can't be read (damaged, or from a newer version after an update was rolled back), `loadData` copies it untouched to `budget-data-unreadable-v1` before starting empty, so it is never saved over. Every other saved copy of the data (the backup file, `before-import-v1`, `dev-backup-v6`) carries its data version and goes through the same functions.

**Persistence, `apps/mobile/src/lib/storage.ts`.**
- `expo-sqlite/kv-store`, synchronous.
- **Backup files.** The phone is the only copy of the data: there is no server or sync (ADR-0002 is deprecated). The Backup card (`apps/mobile/src/components/backup-card.tsx`, on the Budget tab in every build) exports the whole `BudgetData` as a JSON file and imports one back. The file format lives in `packages/core/src/backup.ts`: `serializeBackup` wraps the data with a `format` marker and its `version` (`DATA_VERSION`), and `parseBackup` upgrades older files with `upgradeData` and rejects anything else, a newer version, or a damaged file. Exported files outlive app versions, so this relies on the migrations above. File I/O is `apps/mobile/src/lib/backup-file.ts` (`expo-file-system` + `expo-sharing` share sheet, `expo-document-picker`). Import saves the previous data under `before-import-v1` for "Undo last import"; the date of the last export is under `last-backup-v1`, read through `useBudget()` (`lastBackup`, `markBackedUp`).
- **Backup due.** `isBackupDue` (core `backup.ts`): there is data (an expense or a recurring item) and no backup in `BACKUP_DUE_AFTER_DAYS` (14) days, or ever. While due, the Budget tab shows an empty badge (a dot, `NativeTabs.Trigger.Badge hidden={!backupDue}` in `app-tabs.tsx`) and the Backup card says so. Only "Export backup file" clears it; iOS doesn't report whether the shared file was saved, so closing the share sheet counts.
- **Spreadsheet export.** "Export to spreadsheet" on the Backup card shares `expensesCsv(data)` (core `spreadsheet.ts`): every expense, oldest first, as Date, Amount, Note, Location, Type (`Daily`, the variable expense's name, or `Excluded`, from `expenseKind`), with a UTF-8 BOM and CRLF lines. It is not a backup and doesn't clear "Backup due". All files go through `shareFile` in `backup-file.ts`; there is no email composer (the user doesn't use Apple Mail).
- **Unreadable data.** When `loadData` keeps unreadable data under `budget-data-unreadable-v1`, the Backup card says so and offers to export it as a file, then to delete it.

**Navigation.**
- `apps/mobile/src/app/` has four tab screens:
  - `index` (Today): deliberately minimal, showing only the ring, tomorrow's budget, and the add button.
  - `period` (labelled Month): a "Spending by month" chart (`monthly-chart.tsx`, from core `monthlySpending`: the last 6 months' daily expenses against each month's discretionary money, prorated in the first month; shown from 2 tracked months, tap a bar to view that month), then the summary, then each day's expenses, with ‹ › to step back through past months. Past months use their own income, fixed and variable expenses (their month snapshot).
  - `rewards`
  - `budget`
- Tabs are defined in `apps/mobile/src/components/app-tabs.tsx` (NativeTabs, using `sf`/`md` icon props; `md` icons need `expo-symbols`).
- The add-expense flow (`apps/mobile/src/components/add-expense-sheet.tsx`) is a React Native `Modal` rather than a router modal route. Passing `expense` puts it in edit mode, opened by tapping an expense on the Month tab; give it a `key` per expense, because its fields are only read from props on mount. NativeTabs nested under a root Stack is undocumented, and this keeps one code path for iOS and Android.

**UI.**
- Shared primitives (`Screen`, `Card`, `Row`, `Field`, `MoneyField`, `Segmented`, `Button`, `ItemRow`) are in `apps/mobile/src/components/budget-ui.tsx`. Text and plain views use `ThemedText` (`type` variant + `themeColor` key into the palette) and `ThemedView` from the template, rather than raw `Text`/`View` with hand-picked colors. Long explanations go in a `Card`'s `info` prop (one string per paragraph), shown in a popup from an ⓘ button by the title, not as text in the card.
- **Developer tools** (`apps/mobile/src/components/dev-tools.tsx`) sit at the bottom of the Budget tab when `__DEV__` is true. They can move the date (optionally logging spending on each skipped day), load scenarios from `packages/core/src/dev-scenarios.ts` (including one with a finished month's overrun and underrun, and one with an income change partway through the history; `dev-scenarios.test.ts` checks they still show those), replay celebrations, and back up or restore data (`dev-backup-v6`; backed up automatically before the first change). `Screen` shows a red banner while the date is simulated.
- Colors come from `Colors` in `apps/mobile/src/constants/theme.ts`, read through `useTheme()`. The app is always dark (`userInterfaceStyle: "dark"`): both schemes point at one "dusk" palette (indigo surfaces; marigold `accent` for actions, mint `positive`, coral `negative`). Keep those three meanings.
- Titles and money amounts use Bricolage Grotesque (`Display` in theme.ts, loaded with `useFonts` in the root layout). Each weight is its own family: set `fontFamily: Display.x` and no `fontWeight`.
- Money is formatted by `formatMoney` / `formatWholeMoney` with a hard-coded "$": a currency `Intl` formatter shows "US$" on phones set to non-US regions.
- `apps/mobile/src/components/budget-ring.tsx` draws the Today chart with `react-native-svg`. Its color goes mint → marigold → coral once less than 50% of today's budget is left. The arc spans the larger of today's budget and `standardToday`; a gap marks where the standard part ends, and past it the arc is tinted green (rolled over, with that part of the fill drawn lighter) or red (taken away by earlier overspending).
- The ring animates with a small `requestAnimationFrame` tween, **not Reanimated**: Reanimated's `useAnimatedProps` did not update SVG color props when the app also ran on web.

**Error screen.** `apps/mobile/src/app/_layout.tsx` exports `ErrorScreen` (`components/error-screen.tsx`) as Expo Router's `ErrorBoundary`, so a crash anywhere, `BudgetProvider` included, shows it instead of a blank app. It renders outside `BudgetProvider`, so it must not use `useBudget()`. Its only button, Try again, checks for a newer update, downloads it and reloads (in development, where `expo-updates` is off, it just re-renders). `expo-updates` itself already rolls back an update that crashes before the first screen appears; this covers later crashes, which it only fixes forward: publish a fixed update.

**Releases.** iOS goes out as ad hoc builds (`eas build -p ios --profile preview`, devices registered with `eas device:create`), not TestFlight. JavaScript and asset changes ship over the air with EAS Update (`expo-updates`): `eas update --channel preview --message "..."` from `apps/mobile`. `runtimeVersion` uses the `appVersion` policy, so an update only reaches builds with the same `version` in `app.json`: any native change (a native library, an `app.json` native setting, an SDK upgrade) must bump `version` and ship as a new build, never as an update.

**Over the air or rebuild?** An update replaces only the JavaScript bundle and the assets it imports; the compiled iOS app stays the same. When a change is finished, say which one it needs.
- **Over the air (`eas update`):**
  - Any code in `packages/core/src` or `apps/mobile/src`: budget math, screens, components, styles, theme colors, text.
  - Images and fonts imported or loaded from code (`require(...)`, `useFonts`).
  - Adding, removing or upgrading a pure-JavaScript npm package.
  - `extra` in `app.json`.
- **Rebuild (raise `version` in `app.json`, then `eas build -p ios --profile preview`):**
  - Adding, removing or upgrading a package with native code. A package has native code if `node_modules/<pkg>` contains an `ios/` folder, a `*.podspec` or `expo-module.config.json`, or if it adds an entry to `plugins`. Most `expo-*` packages do.
  - Upgrading the Expo SDK or React Native.
  - Native settings in `app.json`: `name`, `icon`, `ios.icon`, the splash screen, `scheme`, `orientation`, `userInterfaceStyle`, `ios.*` (bundle identifier, permissions, `supportsTablet`, `infoPlist`), `plugins`, `updates` and `runtimeVersion`.
  - Build profile settings in `eas.json`, such as `channel`.
- **When unsure, rebuild.** A new build with a higher `version` is always safe. An update that needs native code the installed build doesn't have can crash it on launch.

## Gotchas

- RN 0.88 types: type a TextInput ref as `ComponentRef<typeof TextInput>` (exported from budget-ui as `TextInputRef`). `StyleSheet.absoluteFillObject` no longer exists; use `StyleSheet.absoluteFill`.
- The React Compiler is on, so don't add manual `useMemo`/`useCallback`.
- Metro started with `CI=1` does not watch files; restart it after edits.
- The app runs only on phones: there is no web build (no `*.web.ts` files, `react-native-web` or `react-dom`). Don't add web-only code paths.
- All current native dependencies (`expo-sqlite`, `react-native-svg`, `expo-haptics`, `expo-file-system`, `expo-sharing`, `expo-document-picker`, `expo-updates`) are included in Expo Go, so the app runs there. Adding a library that isn't requires a development build (see AGENTS.md).

## Agent skills

### Issue tracker

Issues and specs are local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
