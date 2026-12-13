import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/budget';
import { parseISODate } from '@/lib/dates';
import { computeRewards } from '@/lib/rewards';
import { computeSavings, INVESTMENT_RATE, nextCelebration } from '@/lib/savings';
import { useBudget } from '@/state/budget-context';

/**
 * Shows confetti and fires a success haptic the first time a month's investment target is
 * reached or a goal is finished. Mounted once at the root so it appears on whichever tab is open.
 */
export function SavingsCelebration() {
  const { data, today, markMonthCelebrated, markGoalCelebrated } = useBudget();
  const savings = computeSavings(data, computeRewards(data, today).history, today);
  const celebration = nextCelebration(data, savings);
  const id = celebration ? (celebration.kind === 'month' ? `month:${celebration.month.start}` : `goal:${celebration.goal.goal.id}`) : null;

  useEffect(() => {
    if (!id) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // A second, heavier tap a moment later makes it feel like a celebration rather than a ping.
    const timer = setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [id]);

  if (!celebration) return null;

  let emoji: string;
  let title: string;
  let body: string;
  let dismiss: () => void;
  if (celebration.kind === 'month') {
    const { month } = celebration;
    const monthName = parseISODate(month.end).toLocaleDateString(undefined, { month: 'long' });
    emoji = '🎉';
    title = 'Investment goal reached!';
    body = `You moved ${formatMoney(month.invested)} into savings & investments ${
      month.current ? 'this month' : `in ${monthName}`
    }. That's ${Math.round(INVESTMENT_RATE * 100)}% of your income, put to work.`;
    dismiss = () => markMonthCelebrated(month.start);
  } else {
    const { goal } = celebration.goal;
    emoji = goal.emoji;
    title = `${goal.name}: fully funded!`;
    body = `You saved ${formatMoney(goal.target)} for it, one day at a time. Mark it bought on the Rewards tab when you get it.`;
    dismiss = () => markGoalCelebrated(goal.id);
  }

  return (
    <Modal transparent animationType="fade" visible onRequestClose={dismiss}>
      <View key={id} style={styles.backdrop}>
        <Confetti />
        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText style={styles.emoji}>{emoji}</ThemedText>
          <ThemedText type="subtitle" style={{ textAlign: 'center', fontSize: 26, lineHeight: 32 }}>
            {title}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>
            {body}
          </ThemedText>
          <Button label="Keep it going" onPress={dismiss} />
        </ThemedView>
      </View>
    </Modal>
  );
}

const PIECES = 48;

function Confetti() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const colors = [theme.accent, theme.positive, theme.negative, '#7C8CFF', '#C77DFF', '#FFE066'];
  const [pieces] = useState(() =>
    Array.from({ length: PIECES }, (_, i) => ({
      key: i,
      x: Math.random(),
      drift: (Math.random() - 0.5) * 120,
      delay: Math.random() * 600,
      duration: 2200 + Math.random() * 1600,
      spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540),
      size: 7 + Math.random() * 7,
      round: Math.random() < 0.3,
      color: i % 6,
    })),
  );

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map(({ key, color, ...p }) => (
        <ConfettiPiece key={key} {...p} color={colors[color]} width={width} height={height} />
      ))}
    </View>
  );
}

function ConfettiPiece({
  x,
  drift,
  delay,
  duration,
  spin,
  size,
  round,
  color,
  width,
  height,
}: {
  x: number;
  drift: number;
  delay: number;
  duration: number;
  spin: number;
  size: number;
  round: boolean;
  color: string;
  width: number;
  height: number;
}) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.in(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [progress, duration, delay]);

  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: x * width,
        top: -20,
        width: size,
        height: round ? size : size * 0.45,
        borderRadius: round ? size / 2 : 1,
        backgroundColor: color,
        opacity: progress.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height + 40] }) },
          { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, drift] }) },
          { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${spin}deg`] }) },
        ],
      }}
    />
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
    alignItems: 'stretch',
  },
  emoji: {
    fontSize: 56,
    lineHeight: 66,
    textAlign: 'center',
  },
});
