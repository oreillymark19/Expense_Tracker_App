import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AddExpenseSheet } from '@/components/add-expense-sheet';
import { Card, ItemRow, ProgressBar, Row, Screen } from '@/components/budget-ui';
import { MonthlyChart } from '@/components/monthly-chart';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  type BudgetData,
  dailyBreakdown,
  type DayResult,
  type Expense,
  type ExpenseAssignment,
  expenseChoiceKey,
  expenseChoices,
  expenseKind,
  formatMoney,
  formatShortDate,
  getPeriod,
  monthlySpending,
  nextPeriod,
  parseISODate,
  periodTotals,
  previousPeriod,
  variableProgress,
} from '@budget/core';
import { useBudget } from '@/state/budget-context';

export default function PayPeriodScreen() {
  const theme = useTheme();
  const { data, summary, today, removeExpense, setExpenseAssignment } = useBudget();
  /** Start date of the month being viewed; null means the current month. */
  const [viewing, setViewing] = useState<string | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);

  const period = viewing ? getPeriod(viewing) : summary.period;
  const isCurrent = period.start === summary.period.start;
  const earliest = data.expenses.reduce((min, e) => (e.date < min ? e.date : min), data.startedOn);
  const canGoBack = period.start > earliest;

  const days = dailyBreakdown(data, period, today);
  const variables = variableProgress(data, period);
  const { discretionary, activeDays, prorated } = periodTotals(data, period);
  const spent = days.reduce((sum, d) => sum + d.spent, 0);
  const overrun = days.reduce((sum, d) => sum + d.overrun, 0);
  const underrun = days.reduce((sum, d) => sum + d.underrun, 0);
  const finished = period.end < today;
  // Underruns are only added once the month is finished, so this equals the sum of its days' nets.
  const remaining = discretionary - spent - overrun + underrun;
  const notCounted = days
    .flatMap((d) => d.expenses)
    .filter((e) => expenseKind(data, e) === 'excluded')
    .reduce((sum, e) => sum + e.amount, 0);
  const savedDays = days.filter((d) => d.status === 'saved').length;
  const finishedDays = days.filter((d) => d.status === 'saved' || d.status === 'over').length;
  const shownDays = days
    .filter((d) => d.status !== 'future' && (d.status !== 'untracked' || d.expenses.length > 0))
    .reverse();

  const go = (start: string | null) => setViewing(start === summary.period.start ? null : start);
  const months = monthlySpending(data, today);

  return (
    <Screen title="Month" subtitle={isCurrent ? 'Current month' : 'Past month'}>
      <View style={styles.switcher}>
        <NavButton
          label="‹"
          accessibilityLabel="Previous month"
          disabled={!canGoBack}
          onPress={() => go(previousPeriod(period).start)}
        />
        <ThemedText type="smallBold" style={{ fontSize: 16 }}>
          {formatShortDate(period.start)} – {formatShortDate(period.end)}
        </ThemedText>
        <NavButton
          label="›"
          accessibilityLabel="Next month"
          disabled={isCurrent}
          onPress={() => go(nextPeriod(period).start)}
        />
      </View>

      {months.length >= 2 && <MonthlyChart months={months} selected={period.start} onSelect={go} />}

      <Card title="Summary">
        {isCurrent && <Row label="Days left (incl. today)" value={String(summary.daysRemaining)} />}
        <Row label="Discretionary for month" value={formatMoney(discretionary)} />
        <Row label="Spent" value={formatMoney(spent)} />
        {overrun > 0.005 && <Row label="Overruns" value={formatMoney(overrun)} valueColor={theme.negative} />}
        {underrun > 0.005 && (
          <Row label="Underruns (to savings)" value={formatMoney(underrun)} valueColor={theme.positive} />
        )}
        <Row
          label={isCurrent ? 'Remaining' : 'Left over'}
          value={formatMoney(remaining)}
          valueColor={remaining < 0 ? theme.negative : undefined}
        />
        <Row label="Even daily average" value={formatMoney(activeDays > 0 ? discretionary / activeDays : 0)} />
        {prorated && (
          <Row label="Prorated (you started mid-month)" value={`${activeDays} of ${period.totalDays} days`} />
        )}
        {isCurrent && summary.tomorrowAllowance !== null && (
          <Row label="Tomorrow's budget if you stop now" value={formatMoney(summary.tomorrowAllowance)} />
        )}
        {finishedDays > 0 && (
          <Row
            label="Days under budget"
            value={`${savedDays} of ${finishedDays}`}
            valueColor={savedDays === finishedDays ? theme.positive : undefined}
          />
        )}
        {notCounted > 0 && <Row label="Excluded" value={formatMoney(notCounted)} />}
      </Card>

      {variables.length > 0 && (
        <Card title="Variable expenses">
          {variables.map((v) => {
            const over = v.left < 0;
            return (
              <View key={v.id} style={styles.variable}>
                <Row label={v.name} value={`${formatMoney(v.assigned)} of ${formatMoney(v.estimate)}`} />
                <ProgressBar
                  value={v.estimate > 0 ? v.assigned / v.estimate : v.assigned > 0 ? 1 : 0}
                  color={over ? theme.negative : theme.positive}
                  thin
                />
                <ThemedText type="small" style={{ color: over ? theme.negative : theme.textSecondary }}>
                  {over
                    ? `Over by ${formatMoney(-v.left)}, taken out of the days from when it went over`
                    : !finished
                      ? `${formatMoney(v.left)} left`
                      : v.left > 0.005
                        ? `${formatMoney(v.left)} unspent, added to savings on ${formatShortDate(period.end)}`
                        : 'Used exactly'}
                </ThemedText>
              </View>
            );
          })}
        </Card>
      )}

      {shownDays.length === 0 && (
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            Nothing logged in this period.
          </ThemedText>
        </Card>
      )}

      {shownDays.map((day) => (
        <DayCard
          key={day.date}
          day={day}
          data={data}
          onRemove={removeExpense}
          onAssign={setExpenseAssignment}
          onEdit={setEditing}
        />
      ))}

      {editing && (
        <AddExpenseSheet key={editing.id} visible expense={editing} onClose={() => setEditing(null)} />
      )}
    </Screen>
  );
}

function DayCard({
  day,
  data,
  onRemove,
  onAssign,
  onEdit,
}: {
  day: DayResult;
  data: BudgetData;
  onRemove: (id: string) => void;
  onAssign: (id: string, assignment: ExpenseAssignment) => void;
  onEdit: (expense: Expense) => void;
}) {
  // Tapping an expense's chip moves it to the next choice: Daily → each variable expense → Excluded.
  const choices = expenseChoices(data, day.date);
  const theme = useTheme();
  const weekday = parseISODate(day.date).toLocaleDateString(undefined, { weekday: 'short' });
  const status = {
    saved: { text: '✓ Under budget', color: theme.positive },
    over: { text: `Over budget by ${formatMoney(day.spent - day.allowance)}`, color: theme.negative },
    today: { text: 'In progress', color: theme.textSecondary },
    untracked: { text: 'Before tracking', color: theme.textSecondary },
    future: { text: '', color: theme.textSecondary },
  }[day.status];

  return (
    <Card>
      <View style={styles.dayHeader}>
        <ThemedText type="smallBold">
          {weekday}, {formatShortDate(day.date)}
        </ThemedText>
        <ThemedText type="smallBold" style={{ color: status.color, fontSize: 13 }}>
          {status.text}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Budget {formatMoney(day.allowance)} · spent {formatMoney(day.spent)}
        {(day.status === 'saved' || day.status === 'over') && Math.abs(day.net) > 0.005 && (
          <ThemedText type="small" style={{ color: day.net < 0 ? theme.negative : theme.positive }}>
            {' · '}
            {day.net < 0 ? `−${formatMoney(-day.net)} from savings` : `+${formatMoney(day.net)} to savings`}
          </ThemedText>
        )}
      </ThemedText>
      {day.underrun > 0.005 && (
        <ThemedText type="small" style={{ fontSize: 12, lineHeight: 16, color: theme.positive }}>
          Includes {formatMoney(day.underrun)} left unspent on variable expenses this month
        </ThemedText>
      )}
      {day.status !== 'untracked' && Math.abs(day.rollover) > 0.005 && (
        <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }}>
          {formatMoney(day.baseline)} standard{' '}
          <ThemedText type="small" style={{ fontSize: 12, lineHeight: 16, color: day.rollover < 0 ? theme.negative : theme.positive }}>
            {day.rollover < 0 ? '−' : '+'} {formatMoney(Math.abs(day.rollover))}{' '}
            {day.rollover < 0 ? 'taken by overspending or an overrun' : 'rolled over from earlier days'}
          </ThemedText>
        </ThemedText>
      )}
      {day.expenses.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={{ fontStyle: 'italic' }}>
          No spending
        </ThemedText>
      ) : (
        [...day.expenses].reverse().map((e) => {
          const index = choices.findIndex((c) => c.key === expenseChoiceKey(data, e));
          const current = choices[index];
          const next = choices[(index + 1) % choices.length];
          return (
            <ItemRow
              key={e.id}
              title={e.note || 'Expense'}
              detail={e.location || undefined}
              amount={formatMoney(e.amount)}
              tag={current}
              nextTag={next}
              onPressTag={() => onAssign(e.id, next.fields)}
              onPress={() => onEdit(e)}
              onRemove={() => onRemove(e.id)}
            />
          );
        })
      )}
    </Card>
  );
}

function NavButton({
  label,
  accessibilityLabel,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [{ opacity: disabled ? 0.25 : pressed ? 0.6 : 1 }]}>
      <ThemedView type="backgroundElement" style={styles.navButton}>
        <ThemedText style={{ fontSize: 22, lineHeight: 24 }}>{label}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  switcher: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  variable: {
    gap: Spacing.one,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
