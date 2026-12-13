import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AddExpenseSheet } from '@/components/add-expense-sheet';
import { BudgetRing } from '@/components/budget-ring';
import { Button, Card, Screen } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { Display, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney, formatWholeMoney } from '@/lib/budget';
import { formatLongDate } from '@/lib/dates';
import { useBudget } from '@/state/budget-context';

export default function TodayScreen() {
  const theme = useTheme();
  const { recurring, summary, today } = useBudget();
  const [adding, setAdding] = useState(false);

  const tomorrow = summary.tomorrowAllowance;

  return (
    <Screen title="Today" subtitle={formatLongDate(today)}>
      {recurring.incomes.length === 0 && (
        <Card>
          <ThemedText type="smallBold">Set up your budget first</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Add your income, fixed and variable expenses so we can work out how much you can spend each day.
          </ThemedText>
          <Button label="Go to Budget" onPress={() => router.push('/budget')} />
        </Card>
      )}

      <Card style={styles.ringCard}>
        <BudgetRing left={summary.leftToday} budget={summary.dailyAllowance} standard={summary.standardToday} />
        {Math.abs(summary.rolledOver) > 0.005 && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.breakdown}>
            {formatMoney(summary.standardToday)} standard{' '}
            <ThemedText type="small" style={{ color: summary.rolledOver < 0 ? theme.negative : theme.positive }}>
              {summary.rolledOver < 0 ? '−' : '+'} {formatMoney(Math.abs(summary.rolledOver))}{' '}
              {summary.rolledOver < 0 ? 'taken by overspending on earlier days' : 'rolled over from earlier days'}
            </ThemedText>
          </ThemedText>
        )}
      </Card>

      <Card style={styles.tomorrow}>
        {tomorrow === null ? (
          <>
            <ThemedText type="smallBold">Last day of this month</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              A new month starts tomorrow.
            </ThemedText>
          </>
        ) : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Tomorrow&apos;s budget if you stop now
            </ThemedText>
            <ThemedText
              style={[styles.tomorrowAmount, { color: tomorrow < 0 ? theme.negative : theme.positive }]}>
              {formatWholeMoney(tomorrow)}
            </ThemedText>
          </>
        )}
      </Card>

      <Button label="+  Add expense" onPress={() => setAdding(true)} />

      <AddExpenseSheet visible={adding} onClose={() => setAdding(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  ringCard: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
  breakdown: {
    textAlign: 'center',
    marginTop: -Spacing.two,
  },
  tomorrow: {
    alignItems: 'center',
    gap: Spacing.half,
  },
  tomorrowAmount: {
    fontFamily: Display.extraBold,
    fontSize: 36,
    lineHeight: 42,
    fontVariant: ['tabular-nums'],
  },
});
