# Daily Budget

An expense tracker that answers one question: **how much can I spend today?**

You enter your monthly income, your fixed bills and estimates for costs that vary, like groceries. The app turns what's left into a budget for each day of the month. Spend less than a day's budget and the rest rolls over to the days ahead; spend more and the days ahead get a little less. Whatever you don't spend goes, half and half, into investments and the things you're saving up for.

It's built with Expo and React Native, runs on iOS, Android and the web, and keeps all of its data on your device: there are no accounts and no server.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/today.png" width="200" alt="Today tab: a ring showing $74 left of today's $74 budget, made of a $54.84 standard budget plus $19.16 rolled over, with tomorrow's budget and an Add expense button"><br><b>Today</b></td>
    <td align="center"><img src="docs/screenshots/month.png" width="200" alt="Month tab: the month's summary, progress on the groceries and gas estimates, and today's card"><br><b>Month</b></td>
    <td align="center"><img src="docs/screenshots/rewards.png" width="200" alt="Rewards tab: where today's unspent money would go, progress toward the monthly investment target, and a savings goal"><br><b>Rewards</b></td>
    <td align="center"><img src="docs/screenshots/budget.png" width="200" alt="Budget tab: the month, the tracking start date, and the income and fixed expense lists"><br><b>Budget</b></td>
  </tr>
</table>

## How the budget works

Everything is budgeted by calendar month, from the 1st to the last day.

- **Discretionary money** is your income minus your fixed expenses (rent, phone) and your variable expense estimates (groceries, gas). It's what's left for day-to-day spending.
- **Standard budget:** each day's even share of the month's discretionary money.
- **Daily budget:** what you can spend today. It's the discretionary money not yet spent, divided by the days left, today included. The difference from the standard budget is the **rollover**: money carried over from earlier days, or taken away by overspending.

For example, with $4,000 of income, $1,650 of fixed expenses and $650 of variable estimates, a 30-day month has $1,700 of discretionary money: a standard budget of $56.67 a day. Spend $30 on the 1st and the other $26.67 is shared between the 29 days left, so each one's daily budget goes up by $0.92.

### Logged expenses

Every expense you log is one of three kinds:

| Kind | What it does |
|---|---|
| **Daily** | Counts against that day's budget. Most spending is this. |
| **Assigned** | Drawn from one of your variable expense estimates (say, a grocery run against the groceries estimate) instead of a day's budget. |
| **Excluded** | A one-off big purchase that's listed but never counts. |

If a variable expense goes over its estimate, the **overrun** is taken out of that day and the rest of the month, spread evenly. If it ends the month under its estimate, the **underrun** (what was left unspent) is added to your savings on the month's last day.

### Savings and rewards

At the end of each day, its **net** (the standard budget minus what was spent) goes to savings: half to **investments**, half to your **goals**, divided by each goal's share. A day that overspends takes money back out the same way. Each month has an **investment target** of 10% of that month's income, and the app celebrates when you reach it, or finish a goal.

The Rewards tab also counts your streak of days under budget. Nothing here is stored: rewards and savings are worked out again from your expenses every time, so correcting an old expense updates them.

### Other details

- **Starting mid-month:** the first month is prorated, so income and expenses are scaled to the days from the day you start tracking.
- **Changing your income or bills:** a change applies to the current month and every later month. Finished months keep the amounts they had (see [ADR-0001](docs/adr/0001-recurring-amounts-never-rewrite-past-months.md)), so past months on the Month tab show what you actually had at the time.
- **Backing up:** your data is stored only on your phone. The Backup card on the Budget tab exports everything to one JSON file, which you can save to iCloud Drive or Google Drive, or email to yourself. Importing a backup file replaces all your data, and you can undo it until the next import.

[GLOSSARY.md](GLOSSARY.md) defines each of these terms precisely.

## Running it

You need [Node.js](https://nodejs.org/) and npm.

```bash
npm install          # from the repo root: installs every workspace
npm start            # starts Expo in apps/mobile
```

Then press `w` to open the web version, or scan the QR code with [Expo Go](https://expo.dev/go) on your phone. Every native module the app uses ships with Expo Go, so no custom build is needed.

| Command | Run from | What it does |
|---|---|---|
| `npm start` | repo root | Starts the dev server (same as `npx expo start` in `apps/mobile`; add `-- --clear` to reset Metro's cache) |
| `npm test` | repo root | Runs every workspace's tests once (Vitest, in `packages/core`) |
| `npm run typecheck` | repo root | Typechecks every workspace (`npx tsc --noEmit` in each) |
| `npx expo lint` | `apps/mobile` | Lints the app |

### Developer tools

In a development build, the bottom of the Budget tab has developer tools. They can:

- move the app's date forward or back, optionally logging spending on each day skipped;
- load sample data, including a month with a variable expense overrun and underrun, and a history with a change of income partway through;
- replay celebrations;
- back up and restore your real data. It's backed up automatically before the first change a tool makes.

## How the code is organised

The repo is a set of npm workspaces:

```
apps/
  mobile/           The Expo app
    src/
      app/            The four tab screens (Expo Router): index (Today), period (Month), rewards, budget
      components/     Shared UI: cards and fields, the Today ring, the add-expense sheet, the tab bars
      lib/storage*.ts Saving: SQLite key-value storage on phones, localStorage on the web
      state/          The one React context holding all data
packages/
  core/             @budget/core: the budget math, plain TypeScript with no React, React Native or DOM imports
    src/
      budget.ts       Months, expense kinds, daily budgets, overruns and underruns
      savings.ts      How each day's net is split between investments and goals
      rewards.ts      Streaks and days under budget
      dates.ts        Date helpers for local YYYY-MM-DD strings
```

- **The budget math lives in `packages/core` and is pure.** `computeBudget(data, today)` produces every number on screen from your data and today's date, and `dailyBreakdown` replays a month day by day. Screens import these from `@budget/core` and only display what they return.
- **Tests go through those pure functions**, using small hand-built data and expected values worked out by hand. They sit next to the code in `packages/core/src` as `*.test.ts`. A test there also checks that core imports nothing outside itself.
- **All data is one JSON object,** loaded and saved by the context in `apps/mobile/src/state/budget-context.tsx`.

[CLAUDE.md](CLAUDE.md) is the detailed architecture guide, covering the rules the math follows, the conventions and the known gotchas. It's written for AI coding agents but works just as well for people. Design decisions are recorded in [docs/adr](docs/adr).
