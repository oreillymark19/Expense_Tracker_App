# Daily Budget

A personal expense tracker that turns each month's income, fixed expenses and variable expense estimates into how much can be spent today, and sends unspent money to investments and savings goals.

## Budgeting

**Month**:
One calendar month, from its 1st to its last day: the unit everything is budgeted in. A month never starts mid-month.
_Avoid_: Pay period, period, biweekly period

**Discretionary**:
A month's income minus its fixed expenses and its variable expense estimates: the money available for day-to-day spending.
_Avoid_: Spending money, budget (on its own)

**Daily budget**:
The total amount available to spend on a given day: the standard budget plus any rollover.
_Avoid_: Allowance, today's allowance

**Standard budget**:
A day's even share of the month's discretionary money, ignoring rollover. It is the same for every tracked day of a month.
_Avoid_: Baseline, even share

**Rollover**:
Any addition to or subtraction from a day's standard budget caused by earlier days in the same month: positive when they underspent, negative when they overspent or a variable expense overran.
_Avoid_: Carryover, debt

## Days

**Under-budget day**:
A finished day whose daily expenses stayed at or under its daily budget.
_Avoid_: Saved day

**Over-budget day**:
A finished day whose daily expenses went over its daily budget.

**Net**:
A day's standard budget minus its daily expenses and its share of any overrun (plus the month's underruns, on the last day of a finished month): what that day adds to savings, or takes back when negative. An under-budget day can have a negative net when it spent rollover.

**Net saved**:
The sum of a month's nets so far.

**Tracking start**:
The first day the user tracks spending. Days before it never count.
_Avoid_: Started on

**Untracked day**:
A day before the tracking start.

**First month**:
The month containing the tracking start; its income, fixed expenses and variable expense estimates are prorated to the days from the tracking start onward.

## Recurring expenses

**Fixed expense**:
A recurring cost that is the same amount every month, such as rent or a subscription.

**Variable expense**:
A recurring cost that is certain to happen each month but whose amount varies, such as groceries or gas; budgeted by a monthly estimate.
_Avoid_: Spread expense, variable fixed expense

**Overrun**:
The amount by which a variable expense's spending exceeds its estimate within a month. It is taken out of the remaining days of the month, starting with the day it happens.

**Underrun**:
The part of a variable expense's estimate left unspent at the end of a month. It counts as that month's savings.

## Logged expenses

**Expense**:
A single logged purchase. It is a daily expense, an assigned expense or an excluded expense.

**Daily expense**:
An expense that counts against its own day's daily budget.
_Avoid_: Day expense

**Assigned expense**:
An expense drawn from a variable expense's monthly estimate instead of from a daily budget, such as a grocery trip assigned to Groceries.

**Excluded expense**:
An expense that is logged and shown but never counts toward any budget, net or reward: where big one-off purchases, like a flight, go.
_Avoid_: One-off purchase, not counted

## Savings

**Investments**:
The half of every positive net and every underrun that is not split between goals, plus whatever goals cannot take; half of every negative net is taken back from it. Shown as the current month's total, starting from zero each month.
_Avoid_: Invested, savings (for this total)

**Investment target**:
10% of a month's income (prorated in the first month) that the month's investments aim to reach.

**Share**:
A goal's percentage of the goal half of each net.
_Avoid_: Weight, percent

**Goal**:
Something the user is saving up for, with a target amount and optionally a target date.

**Active goal**:
A goal that has not been bought or removed.

**Funded**:
A goal is funded on a day when it receives part of that day's net.
_Avoid_: Open

**Bought**:
A goal the user has marked as purchased; it keeps its balance and receives nothing more.
_Avoid_: Purchased

**Removed**:
A goal the user has taken away; its balance moves to other goals or investments, and its history is kept.
_Avoid_: Deleted

## Your data

**Backup**:
A file holding all of the user's data, from which everything can be restored. The phone holds the only other copy, so a backup is how the data survives a lost phone.
_Avoid_: Sync, export (on its own)

**Backup due**:
The state of having data but no backup made in the last 14 days (or ever).

**Spreadsheet export**:
A file listing every expense, for reading in a spreadsheet. It cannot restore anything.
_Avoid_: Backup (for this file), CSV backup
