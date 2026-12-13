import { StyleSheet, View } from 'react-native';

import { Card, Row, Screen } from '@/components/budget-ui';
import { GoalsCard, InvestmentCard, TodayPending } from '@/components/savings-cards';
import { ThemedText } from '@/components/themed-text';
import { Display, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dailyBreakdown, formatMoney } from '@/lib/budget';
import { parseISODate } from '@/lib/dates';
import { computeRewards } from '@/lib/rewards';
import { computeSavings, previewSplit } from '@/lib/savings';
import { useBudget } from '@/state/budget-context';

export default function RewardsScreen() {
  const theme = useTheme();
  const { data, summary, today } = useBudget();
  const rewards = computeRewards(data, today);
  const savings = computeSavings(data, rewards.history, today);

  // What today adds if it ends now: the same rule the history uses.
  const todayResult = dailyBreakdown(data, summary.period, today).find((d) => d.date === today);
  const todayNet = todayResult ? todayResult.net : 0;
  const onTrack = summary.spentToday === 0 || summary.leftToday >= 0;
  const recent = rewards.history.slice(-14);
  const pending = previewSplit(data, savings, today, todayNet);
  const periodNet = savings.periodInvested + savings.periodGoals;

  return (
    <Screen title="Rewards" subtitle="Every dollar you don't spend goes to work">
      {Math.abs(todayNet) > 0.005 && <TodayPending invested={pending.invested} goals={pending.goals} />}
      <InvestmentCard savings={savings} />
      <GoalsCard savings={savings} />

      <View style={styles.pair}>
        <Card style={[styles.center, styles.half]}>
          <ThemedText style={styles.bigEmoji}>{rewards.currentStreak > 0 ? '🔥' : '🪵'}</ThemedText>
          <ThemedText style={styles.bigNumber}>{rewards.currentStreak}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
            day streak · best {rewards.bestStreak}
          </ThemedText>
        </Card>
        <Card style={[styles.center, styles.half]}>
          <ThemedText style={styles.bigEmoji}>{onTrack ? '🎯' : '😬'}</ThemedText>
          <ThemedText style={[styles.bigNumber, { color: onTrack ? theme.positive : theme.negative }]}>
            {rewards.savingDays}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
            days under budget · {onTrack ? 'on track today' : 'over budget today'}
          </ThemedText>
        </Card>
      </View>

      {recent.length > 0 && (
        <Card title="Last 14 days">
          <View style={styles.dots}>
            {recent.map((d) => (
              <View key={d.date} style={styles.dotColumn}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: d.status === 'saved' ? theme.positive : theme.negative },
                  ]}
                />
                <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 10, lineHeight: 12 }}>
                  {parseISODate(d.date).toLocaleDateString(undefined, { weekday: 'narrow' })}
                </ThemedText>
              </View>
            ))}
          </View>
        </Card>
      )}

      <Card title="This pay period">
        <Row
          label="Net saved"
          value={formatMoney(periodNet)}
          valueColor={periodNet < 0 ? theme.negative : theme.positive}
        />
        <Row label="To investments" value={formatMoney(savings.periodInvested)} />
        <Row label="To goals" value={formatMoney(savings.periodGoals)} />
        <ThemedText type="small" themeColor="textSecondary">
          Each finished day adds its standard budget, its even share of the period&apos;s discretionary money, minus what you spent.
          Spending more than that takes money back out, half from investments and half from goals.
          Money rolled over from earlier days was already saved, so it isn&apos;t counted twice. These
          start again from $0 each pay period; money already in your goals stays there.
        </ThemedText>
      </Card>

    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
  },
  pair: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  half: {
    flex: 1,
    gap: Spacing.half,
  },
  bigEmoji: {
    fontSize: 28,
    lineHeight: 34,
  },
  bigNumber: {
    fontFamily: Display.extraBold,
    fontSize: 34,
    lineHeight: 40,
    fontVariant: ['tabular-nums'],
  },
  dots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  dotColumn: {
    alignItems: 'center',
    gap: Spacing.half,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
});
