# Spec: Calendar months, variable expenses, and month-scoped recurring amounts

Status: ready-for-agent

Vocabulary follows `GLOSSARY.md`. Respects ADR-0001 (recurring amounts never rewrite past months).

## Problem Statement

The app plans each month's daily budget from income and fixed expenses, but three things make that plan wrong or confusing:

- Some recurring costs, such as groceries and gas, are certain to happen every month but vary in amount. Today the user can only enter them as a fixed amount, or log each purchase as a "spread" expense whose cost is split over the rest of the month from the day it is logged. With spread expenses nothing is set aside in advance, so the first weeks of every month show daily budgets that are too generous, and later days are squeezed once the groceries are logged.
- A month can be configured to start on any day from the 1st to the 28th, so a "pay period" can cross two calendar months. The user thinks in calendar months.
- Editing income or a fixed expense rewrites every past month: a raise in December changes November's daily budgets, nets, investments and goal balances after the fact.

The app also uses several names for the same thing ("pay period" and "month", "spending money" and "discretionary", "saved day" for a day that may have taken money out of savings, "one-off purchases" for excluded expenses), which makes the numbers harder to trust.

## Solution

- Every month is a calendar month, from the 1st to its last day. The start-day setting is removed.
- The Budget tab gets a third list next to income and fixed expenses: **variable expenses**, each with an estimated monthly amount (for example Groceries, $400). Estimates are taken out of discretionary money from the first day of the month, so every tracked day of the month has the same standard budget.
- When logging an expense, the user chooses whether it is a **daily expense** (counts against today's daily budget), **assigned** to one of the month's variable expenses (drawn from that estimate instead of from the daily budget), or an **excluded expense** (a big one-off purchase that never counts).
- If a variable expense's assigned expenses go over its estimate, the **overrun** is taken out of the days left in the month, starting with the day it happens. If a variable expense comes in under its estimate, the **underrun** becomes that month's savings when the month ends. Each variable expense is handled on its own.
- Changing any recurring amount (income, a fixed expense, a variable expense estimate), or adding or removing one, applies to the whole current month and every later month. Finished months keep the amounts they had.
- The app's wording follows the glossary: the "Pay Period" tab becomes "Month", "spending money" becomes "discretionary", days are "under budget" or "over budget", and so on.
- There is no real user data yet, so the app starts from a clean storage format with no legacy migrations.

## User Stories

### Months

1. As a user, I want every month to run from the 1st to the last day of the calendar month, so that the app's month matches the month I think in.
2. As a user, I want the month start-day setting removed from the Budget tab, so that there is nothing to configure or get wrong.
3. As a user, I want the "Pay Period" tab to be called "Month", so that the app uses one word for one idea.
4. As a user, I want to step back through past months with ‹ and › on the Month tab, so that I can review how earlier months went.
5. As a user, I want the Month tab to say "Current month" or "Past month", so that I know which one I'm looking at.
6. As a user, I want the Rewards tab's period card to say "This month", so that it uses the same word as the rest of the app.
7. As a user, I want February, 30-day and 31-day months to divide discretionary money by their own number of days, so that every month's standard budget is correct.
8. As a user, I want the day to roll over into a new month at midnight on the 1st, so that the new month's budget starts without restarting the app.

### Variable expenses on the Budget tab

9. As a user, I want a "Variable expenses" list on the Budget tab, so that I can plan for costs like groceries and gas that happen every month but vary.
10. As a user, I want to add a variable expense with a name and an estimated monthly amount, so that the app sets that money aside from the start of the month.
11. As a user, I want to edit a variable expense's name and estimate, so that I can correct my plan when I learn what it really costs.
12. As a user, I want to delete a variable expense, so that I can stop planning for a cost I no longer have.
13. As a user, I want variable expenses shown separately from fixed expenses, so that I can tell costs I estimate apart from costs that never change.
14. As a user, I want the Budget tab's month summary to show income, fixed expenses, variable expense estimates and the resulting discretionary money, so that I can see where my daily budget comes from.
15. As a user, I want discretionary money to equal income minus fixed expenses minus variable expense estimates, so that every planned cost is out of my daily budget before I start spending.
16. As a user starting mid-month, I want my variable expense estimates prorated in my first month like income and fixed expenses, so that my first month isn't charged a full month of groceries for half a month of days.
17. As a new user, I want adding my first variable expense to move the tracking start to today when nothing else has been entered yet, just as adding my first income or fixed expense does, so that setting up mid-month starts proration from today.

### Logging expenses

18. As a user, I want to choose, when logging an expense, whether it is a daily expense, assigned to one of this month's variable expenses, or excluded, so that each purchase is counted the right way.
19. As a user, I want "daily expense" to be the default choice, so that ordinary purchases take one tap.
20. As a user, I want to assign a grocery trip to Groceries, so that it comes out of my grocery estimate and not out of today's daily budget.
21. As a user, I want an assigned expense to leave today's daily budget unchanged while its variable expense is still within its estimate, so that a planned grocery trip doesn't make today look over budget.
22. As a user, I want to log a flight as an excluded expense, so that a big one-off purchase is recorded without distorting my budget or rewards.
23. As a user, I want to see only the variable expenses that exist in the expense's month when assigning it, so that I can't assign a purchase to a cost I didn't plan for that month.
24. As a user, I want to change an existing expense between daily, assigned and excluded, so that I can fix a mistake after logging.
25. As a user, I want the "spread" option removed from the add-expense sheet, so that there is no confusing fourth kind of expense.
26. As a user, I want each expense on the Month tab to show what it was assigned to (or that it was excluded), so that I can check my logging at a glance.

### Overruns and underruns

27. As a user, I want spending past a variable expense's estimate to be taken out of the days left in the month, starting with the day it happens, so that the money is accounted for without making one day look terrible.
28. As a user, I want an overrun to lower today's and later days' daily budgets but not earlier days', so that past days stay the way they were.
29. As a user, I want an overrun to lower the net of the same days whose budgets it lowers, so that my savings never include money that was really spent on groceries.
30. As a user, I want a later assigned expense that adds to an existing overrun to be taken out from its own day onward, so that each extra purchase is handled the same way.
31. As a user, I want a variable expense that ends the month under its estimate to add the unspent part to that month's savings, so that estimating honestly is rewarded.
32. As a user, I want the underrun to be added only once the month has finished, so that the app doesn't count money I might still spend on gas before the month ends.
33. As a user, I want the underrun split between investments and goals like any other positive net, so that savings rules stay the same everywhere.
34. As a user, I want each variable expense's overrun or underrun to stand on its own, so that being over on groceries isn't hidden by gas money I haven't spent yet.
35. As a user, I want the Month tab to show each variable expense's estimate, how much has been assigned to it, and what's left or how much it went over, so that I can see how my estimates are tracking during the month.
36. As a user, I want a negative rollover on Today when an overrun has lowered my daily budget, so that the ring explains why today's budget is below standard.

### Changing recurring amounts

37. As a user, I want changing my income to apply to the whole current month and every later month, so that my current plan reflects the change.
38. As a user, I want past months to keep the income, fixed expenses and variable expense estimates they had, so that a raise in December doesn't rewrite November's savings.
39. As a user, I want adding a fixed or variable expense to apply from the current month, so that a new subscription doesn't reach back into months that didn't have it.
40. As a user, I want deleting a recurring item to remove it from the current month onward but not from past months, so that past months still show what I actually planned.
41. As a user, I want an estimate change made mid-month to apply to the whole month, so that the month's budget is consistent from its first day to its last.
42. As a user, I understand that a mid-month change can turn earlier under-budget days of the same month into over-budget days and change this month's net saved, so that I'm not surprised when they move.
43. As a user, I want past months on the Month tab, and their rewards and savings, to be calculated with that month's own amounts, so that reviewing history shows what really happened.
44. As a user, I want each month's investment target to be 10% of that month's income, so that changing my income doesn't change past targets.
45. As a user, I want deleting a variable expense to turn this month's expenses assigned to it into daily expenses, so that money I really spent still counts.
46. As a user, I want deleting a variable expense to leave past months' assigned expenses alone, so that finished months don't change.

### Days, nets and rewards

47. As a user, I want each finished day labelled "under budget" or "over budget", so that a day's label never claims I saved money when the day actually took some out of savings.
48. As a user, I want a day to count as under budget when its daily expenses are at or under its daily budget, or when I spent nothing, so that streaks reward staying within my budget.
49. As a user, I want assigned and excluded expenses left out of a day's under/over decision, so that a planned grocery trip or a flight never breaks my streak.
50. As a user, I want each day's net to be its standard budget minus its daily expenses minus its share of any overrun, so that a month's nets plus its underruns add up to exactly what was left of its money.
51. As a user, I want streaks, days under budget and net saved to keep being recalculated from my data, so that fixing an old expense fixes my rewards too.

### Today and savings

52. As a user, I want Today's ring to keep showing my daily budget, standard budget and rollover, so that the main screen works as before.
53. As a user, I want tomorrow's budget on Today to include any overrun already taken from the rest of the month, so that tomorrow's number is honest.
54. As a user, I want the "This month" card on Rewards to include last month's underruns in last month, not this month, so that each month's results stay in their own month.
55. As a user, I want month-reached celebrations to use each month's own investment target, so that a celebration means what it says.

### Wording

56. As a user, I want the app to say "discretionary" instead of "spending money", so that the summary uses the same word everywhere.
57. As a user, I want the app to call excluded expenses "excluded" instead of "one-off purchases", so that the label matches the choice I made when logging.

### Developer

58. As the developer, I want the storage format to start fresh with no legacy migrations, so that loading code is short and only handles the current shape.
59. As the developer, I want a test runner and tests for the budget math, so that changes to overruns, underruns and month amounts can be checked in seconds.
60. As the developer, I want the dev scenarios updated to use variable expenses and calendar months, so that I can load realistic data to check the app by hand.
61. As the developer, I want CLAUDE.md updated to describe the new model, so that future agents don't work from the old one.

## Implementation Decisions

### Months

- A month is always a calendar month. Remove `monthStartDay` and the whole settings object if nothing else is left in it. The month-lookup function takes only a date and returns the 1st through the last day of that calendar month; previous/next month helpers follow.
- `monthOf` in the savings module becomes the same calendar-month lookup; months and their stored identifiers (celebrated months, month starts) are each month's 1st.
- Remove the "Pay period" card (the start-day stepper) from the Budget tab. Keep the "Started tracking on" stepper.

### Recurring amounts are recorded per month (ADR-0001)

- Incomes, fixed expenses and variable expenses are no longer three flat lists that apply to every month. They are stored as month snapshots: a list of entries, oldest first, each with the 1st of the month it takes effect from and the full incomes, fixed expenses and variable expenses lists for that month and later months. This follows the same pattern as goal share history.
- The amounts for a month are those of the latest snapshot whose month is on or before it. The current lists shown on the Budget tab are the snapshot for the current month.
- Every change to a recurring item (add, edit name or amount, delete, in any of the three lists) goes through one update path in the state context, like the existing goal update path. It replaces the current month's snapshot if one exists, or adds one for the current month, copying the previous lists and applying the change. Any future action that changes recurring items must use it.
- Recurring items keep stable ids across snapshots, so an item can be followed from month to month and assigned expenses can refer to it.
- Months before the first snapshot use the first snapshot.
- The rule that resets the tracking start to today applies when the first income, fixed expense or variable expense is added while all three lists and the expenses are empty.

### Variable expenses and assigned expenses

- A variable expense is a recurring item with a name and an estimated monthly amount, shaped like income and fixed expense items.
- An expense gains an optional reference to the id of the variable expense it is assigned to. The `spread` flag is removed.
- The expense-kind helper returns one of `daily`, `assigned` or `excluded`. `excluded` wins over an assignment. An expense whose assignment points to a variable expense that doesn't exist in that expense's month counts as `daily`. All budget math goes through this helper, as it does today.
- Deleting a variable expense, as part of the same update, clears the assignment on expenses dated in the current month or later that were assigned to it, turning them into daily expenses. Expenses in earlier months keep their assignment, and still resolve because those months' snapshots still contain the variable expense.
- The add/edit expense sheet replaces the daily/spread/excluded choice with: Daily, one option per variable expense in the expense's month, and Excluded. Daily is the default. The list of variable expenses follows the expense's date if the date is changed.

### Budget math

- Month totals: income, fixed expenses and variable expense estimates come from that month's snapshot, each scaled by active days ÷ total days in the first month. Discretionary = income − fixed − variable estimates. Month totals no longer include anything derived from logged expenses.
- Standard budget for a tracked day = discretionary ÷ active days; it is the same for every tracked day of the month. Untracked days get zero, as now.
- Overrun, per variable expense, per day: replay the month day by day keeping a running total of that variable expense's assigned expenses. On the day the running total first exceeds the month's (prorated) estimate, the amount over the estimate is that day's new overrun; on later days, each additional assigned expense adds its full amount as new overrun. Each day's new overrun is split evenly over that day and the remaining days of the month.
- A day's overrun share is the sum of the per-day pieces of all overruns that began on or before it. That replaces the role spread expenses had: it lowers that day's and later days' daily budgets and nets, never earlier days'.
- Daily budget for a day = (discretionary − daily expenses on earlier days − every overrun that began on or before this day) ÷ days left including this day. In words: what's left of the month's discretionary money after earlier daily spending and all overruns so far, divided over the days left. Rollover = daily budget − standard budget.
- Net for a day = standard budget − daily expenses − that day's overrun share.
- Underrun, per variable expense: estimate − assigned total, when positive, computed only once the month has finished (its last day is before today). The sum of all underruns is added to the net of the month's last day. It does not change that day's under/over status.
- Check: for a finished month, the sum of daily nets plus its underruns equals discretionary − daily expenses − total overrun + total underrun, which is exactly what is left of the month's income after every counted cost.
- Under/over status: compare a day's daily expenses with its daily budget (which already includes overrun), with the same half-cent tolerance and "nothing spent counts as under" rule as today. Assigned and excluded expenses never affect it.
- The summary for today exposes the same figures as now (daily budget, standard budget, rollover, left today, tomorrow's budget), computed with the rules above, plus per-variable-expense progress for the current month: estimate, assigned total, remaining (or overrun amount). The Month tab uses the same progress for any month.
- Days dated after today keep counting against the month, as now.

### Savings and rewards

- Savings and rewards keep replaying every month from the tracking start, now with each month's own amounts. The underrun reaches savings through the last day's net, so the existing split rules (half to investments, half to funded goals by share, the rest to investments) apply unchanged.
- Each month's investment target is 10% of that month's income from its own snapshot, prorated in the first month.
- The preview of today's split uses today's net so far, which now includes today's overrun share.

### Storage

- Data is stored under a new key, and the old key is ignored. There is no migration code: the loader parses the stored blob, or uses defaults if there is none. Remove the biweekly conversion, the removed period fields, the tracking-start fallback, goal share/created-on defaults and the share history fallback.
- The dev backup moves to a new key as well, so an old-format backup can't be restored into the new format.
- Dev scenarios are rewritten for the new shape, with at least one scenario that has variable expenses, an overrun and an underrun across a finished month, and one with a mid-history change to income.

### Wording

- Tabs: "Month" replaces "Pay Period" in both tab definitions (native and web).
- Month tab title "Month", subtitle "Current month" or "Past month". Summary rows say "Discretionary for month", "Excluded (not counted)" instead of "Not counted (one-off purchases)", and the spread row is replaced by variable expense progress.
- Budget tab summary rows: Income, Fixed expenses, Variable expenses, Discretionary.
- Rewards: "This month".
- Day statuses are shown as "Under budget" and "Over budget". "Saved" is not used for a day's status anywhere in the UI.

### Documentation

- CLAUDE.md is rewritten where it describes months, spread expenses, the expense modes, recurring amounts, storage and legacy loading, so it matches this spec and the glossary.

## Testing Decisions

- Add Vitest as a dev dependency with an `npm test` script. The budget library stays free of React Native imports so it runs under Vitest directly.
- One seam: the pure budget functions. Each test builds a plain data fixture and a "today" date, calls the public functions (current-month summary, day-by-day breakdown of a month, rewards, savings), and checks only what they return. Tests never reach into private helpers, and never depend on how a result is computed internally.
- The React state context, storage and screens are not covered by automated tests; they are checked by hand on the web build using the dev scenarios and the date-shifting dev tools.
- Behaviors to cover through the seam, at least:
  - Months: a date in the middle of a month, on the 1st and on the last day; February in a leap and a non-leap year; previous/next month across a year boundary.
  - Discretionary and standard budget with income, fixed and variable estimates; standard budget equal on every tracked day.
  - First-month proration of all three recurring kinds, and untracked days before the tracking start.
  - Assigned expenses within estimate leave daily budgets, nets and statuses unchanged; excluded expenses never count; an assignment to a variable expense missing from that month counts as daily.
  - Overrun: crossing the estimate on a given day lowers that day and later days by the same amount each, leaves earlier days alone, and lowers nets by the same amounts; a second assigned expense after the crossing adds its full amount from its own day; two variable expenses don't offset.
  - Underrun: added to the last day's net only once the month is finished; not present during the month; split between investments and goals by the normal rules.
  - Sum check: a finished month's nets plus underruns equal what is left of its money.
  - Month snapshots: a change in the current month applies to all of the current month and later months; earlier months keep their own amounts, including investment target; an item added this month doesn't exist in earlier months; an item deleted this month still exists in earlier months.
  - Deleting a variable expense: this month's assigned expenses become daily expenses; last month's stay assigned and its numbers don't change.
  - Under/over status with daily expenses, with an overrun lowering the daily budget, and with nothing spent.
- Prior art: there are no tests in the repo yet. CLAUDE.md describes checking the library's math with throwaway scripts, and the dev scenarios contain realistic fixtures that tests can borrow from.

## Out of Scope

- Renaming code identifiers to match the glossary (for example allowance → daily budget, baseline → standard budget, the `saved` status value, `Period` → month). Only user-visible wording changes in this spec; identifier renames can follow separately.
- Migrating existing stored data. There is no real user data; old-format data is ignored.
- Carrying an underrun into the next month's estimate (a buffer that accumulates).
- Variable expenses offsetting each other within a month.
- Suggesting estimates from past spending, or per-variable-expense history charts.
- Automated tests for React components, the state context or storage.
- Recurring amounts that change on a specific day within a month (changes always apply to the whole month).

## Further Notes

- The decision that recurring amounts never rewrite past months is recorded in ADR-0001; the accepted consequence is that a mid-month change still rewrites earlier days of the current month.
- Goal share history and goal removal behaviour are unchanged.
- Expenses dated in a month after the latest snapshot use the latest snapshot, so future-dated expenses keep working.
