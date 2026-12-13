import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Field, ItemRow, MoneyField, Row, Screen } from '@/components/budget-ui';
import { DevTools } from '@/components/dev-tools';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney, parseMoney, type LineItem } from '@/lib/budget';
import { addDays, formatShortDate } from '@/lib/dates';
import { useBudget, type LineItemKind } from '@/state/budget-context';

export default function BudgetScreen() {
  const theme = useTheme();
  const { data, recurring, summary, today, setStartedOn } = useBudget();
  const prorated = summary.activeDays < summary.period.totalDays;

  return (
    <Screen title="Budget" subtitle="Income and expenses that set your daily budget">
      <Card title="Month">
        <ThemedText type="small" themeColor="textSecondary">
          Your discretionary money is averaged across each month. Money you don&apos;t spend one day
          is spread across the remaining days of the month.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          This month: {formatShortDate(summary.period.start)} – {formatShortDate(summary.period.end)} (
          {summary.period.totalDays} days)
        </ThemedText>
        <StartDate
          value={data.startedOn}
          periodStart={summary.period.start}
          today={today}
          earliestExpense={data.expenses.reduce<string | null>((min, e) => (min === null || e.date < min ? e.date : min), null)}
          onChange={setStartedOn}
        />
        {prorated && (
          <ThemedText type="small" style={{ color: theme.accent }}>
            You started on {formatShortDate(data.startedOn)}, so this first month counts {summary.activeDays} of its{' '}
            {summary.period.totalDays} days: income, fixed and variable expenses are prorated to match. Next month uses
            the full amounts.
          </ThemedText>
        )}
      </Card>

      <LineItemSection kind="incomes" title="Income" itemLabel="income" items={recurring.incomes} placeholder="e.g. Paycheck" />
      <LineItemSection
        kind="fixedExpenses"
        title="Fixed expenses"
        itemLabel="fixed expense"
        items={recurring.fixedExpenses}
        placeholder="e.g. Rent"
      />
      <LineItemSection
        kind="variableExpenses"
        title="Variable expenses"
        itemLabel="variable expense"
        items={recurring.variableExpenses}
        placeholder="e.g. Groceries"
        detail="Monthly estimate"
      />

      <Card title={prorated ? `This month (${summary.activeDays} of ${summary.period.totalDays} days)` : 'Per month'}>
        <Row label="Income" value={formatMoney(summary.income)} />
        <Row label="Fixed expenses" value={`− ${formatMoney(summary.fixed - summary.spread)}`} />
        <Row label="Variable expenses" value={`− ${formatMoney(summary.variable)}`} />
        {summary.spread > 0 && (
          <Row label="Spread expenses this month" value={`− ${formatMoney(summary.spread)}`} />
        )}
        <Row
          label="Discretionary"
          value={formatMoney(summary.discretionary)}
          valueColor={summary.discretionary < 0 ? theme.negative : theme.positive}
        />
        <Row label={`Average per day (${summary.activeDays} days)`} value={formatMoney(summary.baselineDaily)} />
      </Card>

      {__DEV__ && <DevTools />}
    </Screen>
  );
}

/**
 * Steps the tracking start date a day at a time within the current month: no earlier than
 * the month's first day, no later than today or the earliest logged expense (an expense before
 * the start would stop counting).
 */
function StartDate({
  value,
  periodStart,
  today,
  earliestExpense,
  onChange,
}: {
  value: string;
  periodStart: string;
  today: string;
  earliestExpense: string | null;
  onChange: (date: string) => void;
}) {
  const theme = useTheme();
  const latest = earliestExpense !== null && earliestExpense < today ? earliestExpense : today;
  const beforePeriod = value < periodStart;
  const canEarlier = value > periodStart;
  // Stepping later only ever lands inside this month (not on a day in an earlier one).
  const canLater = value < latest && latest >= periodStart;
  // From an earlier month, stepping later jumps straight into this one.
  const later = beforePeriod ? periodStart : addDays(value, 1);
  const blockedByExpense = earliestExpense !== null && earliestExpense <= value && earliestExpense < today;

  return (
    <View style={{ gap: Spacing.one }}>
      <View style={styles.inline}>
        <ThemedText type="small" style={{ flex: 1 }}>
          Started tracking on
        </ThemedText>
        <DateStep label="‹" accessibilityLabel="One day earlier" disabled={!canEarlier} onPress={() => onChange(addDays(value, -1))} />
        <ThemedText type="smallBold" style={styles.startDate}>
          {formatShortDate(value)}
        </ThemedText>
        <DateStep label="›" accessibilityLabel="One day later" disabled={!canLater} onPress={() => onChange(later > latest ? latest : later)} />
      </View>
      <View style={styles.inline}>
        <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1, fontSize: 12, lineHeight: 16 }}>
          {beforePeriod
            ? 'You started before this month, so it uses the full monthly amounts.'
            : blockedByExpense && !canLater
              ? `Can't be later than your first logged expense (${formatShortDate(earliestExpense!)}).`
              : 'Days before this date get no budget, and this month is prorated from it.'}
        </ThemedText>
        {value !== periodStart && canEarlier && (
          <Pressable accessibilityRole="button" onPress={() => onChange(periodStart)} hitSlop={8}>
            <ThemedText type="smallBold" style={{ color: theme.accent, fontSize: 13 }}>
              Start of month
            </ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function DateStep({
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
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.dateStep,
        { borderColor: theme.border, opacity: disabled ? 0.3 : pressed ? 0.5 : 1 },
      ]}>
      <ThemedText style={{ fontSize: 20, lineHeight: 22 }}>{label}</ThemedText>
    </Pressable>
  );
}

function LineItemSection({
  kind,
  title,
  itemLabel,
  items,
  placeholder,
  detail = 'Monthly',
}: {
  kind: LineItemKind;
  title: string;
  itemLabel: string;
  items: LineItem[];
  placeholder: string;
  /** Shown under each item's name. */
  detail?: string;
}) {
  const { addLineItem, updateLineItem, removeLineItem } = useBudget();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  /** The item being edited in the fields below, or null when adding. */
  const [editingId, setEditingId] = useState<string | null>(null);
  const parsed = parseMoney(amount);
  const valid = name.trim() !== '' && parsed !== null && parsed > 0;

  const reset = () => {
    setEditingId(null);
    setName('');
    setAmount('');
  };

  const save = () => {
    if (!valid) return;
    const item = { name: name.trim(), amount: parsed };
    if (editingId) updateLineItem(kind, editingId, item);
    else addLineItem(kind, item);
    reset();
  };

  const edit = (item: LineItem) => {
    setEditingId(item.id);
    setName(item.name);
    setAmount(String(item.amount));
  };

  return (
    <Card title={title}>
      {items.map((item) => (
        <ItemRow
          key={item.id}
          title={item.name}
          detail={detail}
          amount={formatMoney(item.amount)}
          onPress={() => edit(item)}
          onRemove={() => {
            if (item.id === editingId) reset();
            removeLineItem(kind, item.id);
          }}
        />
      ))}
      <View style={styles.inline}>
        <Field value={name} onChangeText={setName} placeholder={placeholder} style={{ flex: 1 }} />
        <MoneyField value={amount} onChangeText={setAmount} style={styles.amountInput} accessibilityLabel="Monthly amount" />
      </View>
      <Button
        label={editingId ? `Save ${itemLabel}` : `Add ${itemLabel}`}
        variant="secondary"
        onPress={save}
        disabled={!valid}
      />
      {editingId && <Button label="Cancel" variant="secondary" onPress={reset} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  startDate: {
    minWidth: 64,
    textAlign: 'center',
  },
  dateStep: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  amountInput: {
    width: 110,
  },
});
