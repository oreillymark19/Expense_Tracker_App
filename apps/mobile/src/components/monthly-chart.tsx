import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney, formatWholeMoney, type MonthSpending, parseISODate } from '@budget/core';

const BAR_AREA = 120;

/**
 * Daily expenses month by month (`monthlySpending`), each bar marked at that month's
 * discretionary money: mint at or under it, coral over it, lighter while the month is running.
 * Tapping a bar shows that month.
 */
export function MonthlyChart({
  months,
  selected,
  onSelect,
}: {
  months: MonthSpending[];
  /** Start of the month the Month tab is showing. */
  selected: string;
  onSelect: (start: string) => void;
}) {
  const theme = useTheme();
  const top = Math.max(...months.flatMap((m) => [m.spent, m.discretionary]), 1);
  const height = (value: number) => (Math.max(value, 0) / top) * BAR_AREA;

  return (
    <Card
      title="Spending by month"
      info={[
        "Each bar is a month's daily expenses. Assigned and excluded expenses aren't included.",
        "The line across each bar marks that month's discretionary money. A bar is green when spending stayed at or under it and red when it went over.",
        'The current month is drawn lighter while it fills in. Tap a bar to see that month.',
      ]}>
      <View style={styles.chart}>
        {months.map((m) => {
          const over = m.spent > m.discretionary + 0.005;
          const isSelected = m.period.start === selected;
          const name = parseISODate(m.period.start).toLocaleDateString(undefined, { month: 'short' });
          return (
            <Pressable
              key={m.period.start}
              style={styles.column}
              accessibilityRole="button"
              accessibilityLabel={`${name}: spent ${formatMoney(m.spent)} of ${formatMoney(m.discretionary)}${m.running ? ', so far' : ''}`}
              onPress={() => onSelect(m.period.start)}>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.amount}>
                {formatWholeMoney(m.spent)}
              </ThemedText>
              <View style={styles.barArea}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: height(m.spent),
                      backgroundColor: over ? theme.negative : theme.positive,
                      opacity: m.running ? 0.45 : 1,
                    },
                  ]}
                />
                <View style={[styles.marker, { bottom: height(m.discretionary), backgroundColor: theme.text }]} />
              </View>
              <ThemedText
                type={isSelected ? 'smallBold' : 'small'}
                style={{ color: isSelected ? theme.accent : theme.textSecondary }}>
                {name}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
  },
  amount: {
    fontSize: 11,
  },
  barArea: {
    height: BAR_AREA,
    width: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '70%',
    alignSelf: 'center',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    minHeight: 2,
  },
  marker: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    borderRadius: 1,
  },
});
