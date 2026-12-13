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
  const { data, summary, today, updateSettings, setStartedOn } = useBudget();
  const { settings } = data;
  const prorated = summary.activeDays < summary.period.totalDays;

  return (
    <Screen title="Budget" subtitle="Income and fixed expenses that set your daily budget">
      <Card title="Pay period">
        <ThemedText type="small" themeColor="textSecondary">
          Your discretionary money is averaged across each month. Money you don&apos;t spend one day
          is spread across the remaining days of the month.
        </ThemedText>
        <MonthStartDay value={settings.monthStartDay} onChange={(monthStartDay) => updateSettings({ monthStartDay })} />
        <ThemedText type="small" themeColor="textSecondary">
          Current period: {formatShortDate(summary.period.start)} – {formatShortDate(summary.period.end)} (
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
            {summary.period.totalDays} days: income and fixed expenses are prorated to match. Next month uses
            the full amounts.
          </ThemedText>
        )}
      </Card>

      <LineItemSection kind="incomes" title="Income" itemLabel="income" items={data.incomes} placeholder="e.g. Paycheck" />
      <LineItemSection
        kind="fixedExpenses"
        title="Fixed expenses"
        itemLabel="fixed expense"
        items={data.fixedExpenses}
        placeholder="e.g. Rent"
      />

      <Card title={prorated ? `This month (${summary.activeDays} of ${summary.period.totalDays} days)` : 'Per month'}>
        <Row label="Income" value={formatMoney(summary.income)} />
        <Row label="Fixed expenses" value={`− ${formatMoney(summary.fixed - summary.spread)}`} />
        {summary.spread > 0 && (
          <Row label="Spread expenses this period" value={`− ${formatMoney(summary.spread)}`} />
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
 * Steps the tracking start date a day at a time within the current pay period: no earlier than
 * the period's first day, no later than today or the earliest logged expense (an expense before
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
  // Stepping later only ever lands inside this period (not on a day in an earlier one).
  const canLater = value < latest && latest >= periodStart;
  // From an earlier period, stepping later jumps straight into this one.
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
            ? 'You started before this pay period, so it uses the full monthly amounts.'
            : blockedByExpense && !canLater
              ? `Can't be later than your first logged expense (${formatShortDate(earliestExpense!)}).`
              : 'Days before this date get no budget, and this period is prorated from it.'}
        </ThemedText>
        {value !== periodStart && canEarlier && (
          <Pressable accessibilityRole="button" onPress={() => onChange(periodStart)} hitSlop={8}>
            <ThemedText type="smallBold" style={{ color: theme.accent, fontSize: 13 }}>
              Start of period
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

function MonthStartDay({ value, onChange }: { value: number; onChange: (day: number) => void }) {
  const [text, setText] = useState(String(value));
  const commit = () => {
    const n = parseInt(text, 10);
    if (Number.isInteger(n) && n >= 1 && n <= 28) onChange(n);
    else setText(String(value));
  };
  return (
    <View style={styles.inline}>
      <ThemedText type="small" style={{ flex: 1 }}>
        Period starts on day of month (1–28)
      </ThemedText>
      <Field
        value={text}
        onChangeText={setText}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={2}
        style={styles.smallInput}
        accessibilityLabel="Day of month the period starts"
      />
    </View>
  );
}

function LineItemSection({
  kind,
  title,
  itemLabel,
  items,
  placeholder,
}: {
  kind: LineItemKind;
  title: string;
  itemLabel: string;
  items: LineItem[];
  placeholder: string;
}) {
  const { addLineItem, removeLineItem } = useBudget();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const parsed = parseMoney(amount);
  const valid = name.trim() !== '' && parsed !== null && parsed > 0;

  const add = () => {
    if (!valid) return;
    addLineItem(kind, { name: name.trim(), amount: parsed });
    setName('');
    setAmount('');
  };

  return (
    <Card title={title}>
      {items.map((item) => (
        <ItemRow
          key={item.id}
          title={item.name}
          detail="Monthly"
          amount={formatMoney(item.amount)}
          onRemove={() => removeLineItem(kind, item.id)}
        />
      ))}
      <View style={styles.inline}>
        <Field value={name} onChangeText={setName} placeholder={placeholder} style={{ flex: 1 }} />
        <MoneyField value={amount} onChangeText={setAmount} style={styles.amountInput} accessibilityLabel="Monthly amount" />
      </View>
      <Button label={`Add ${itemLabel}`} variant="secondary" onPress={add} disabled={!valid} />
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
  smallInput: {
    width: 64,
    textAlign: 'center',
  },
  amountInput: {
    width: 110,
  },
});
