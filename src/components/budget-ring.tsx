import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Display, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatWholeMoney } from '@/lib/budget';

const SIZE = 260;
const STROKE = 20;
const RADIUS = (SIZE - STROKE) / 2;
const CENTER = SIZE / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** The ring is a 270° arc with the opening at the bottom. */
const SWEEP = 0.75;
const ARC = CIRCUMFERENCE * SWEEP;

/**
 * Fraction of today's budget left → color.
 * Stays mint down to 50%, then fades through marigold (25%) to coral (0%).
 */
const STOPS = [0, 0.25, 0.5, 1];
// Coral, marigold and mint from the theme (as RGB so the ring can blend between them).
const COLORS: [number, number, number][] = [
  [255, 92, 122], // coral
  [255, 185, 56], // marigold
  [52, 235, 168], // mint
  [52, 235, 168], // mint
];

function colorFor(fraction: number): string {
  const i = Math.max(STOPS.findIndex((stop) => fraction <= stop) - 1, 0);
  const t = Math.min(Math.max((fraction - STOPS[i]) / (STOPS[i + 1] - STOPS[i]), 0), 1);
  const [r, g, b] = COLORS[i].map((c, k) => Math.round(c + (COLORS[i + 1][k] - c) * t));
  return `rgb(${r}, ${g}, ${b})`;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/**
 * Smoothly moves from the previous value to `target` over `duration` ms.
 * (Plain JS rather than Reanimated: Reanimated doesn't update SVG colors on web.)
 */
function useTween(target: number, duration: number): number {
  const [value, setValue] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const start = Date.now();
    let frame = 0;
    const step = () => {
      const t = Math.min((Date.now() - start) / duration, 1);
      current.current = from + (target - from) * easeOutCubic(t);
      setValue(current.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

/** How much of the arc a rounded end cap covers. */
const CAP_FRACTION = STROKE / 2 / ARC;
/** Opacity of the rolled-over part of the fill. */
const ROLLOVER_OPACITY = 0.55;

/** A butt-ended stretch of the ring from `from` to `to` (fractions of the arc). */
function Arc({ from, to, color }: { from: number; to: number; color: string }) {
  if (to - from <= 0) return null;
  return (
    <Circle
      cx={CENTER}
      cy={CENTER}
      r={RADIUS}
      fill="none"
      stroke={color}
      strokeWidth={STROKE}
      strokeDasharray={`${ARC * (to - from)} ${CIRCUMFERENCE}`}
      strokeDashoffset={-ARC * from}
    />
  );
}

/** Point on the ring at `fraction` of the arc, in the rotated frame (arc starts at 3 o'clock). */
function arcPoint(fraction: number, radius: number) {
  const angle = fraction * SWEEP * 2 * Math.PI;
  return { x: CENTER + radius * Math.cos(angle), y: CENTER + radius * Math.sin(angle) };
}

/**
 * `budget` is today's budget and `standard` its share before rollover. The arc spans the larger
 * of the two; a gap marks where the standard part ends. Past it, the arc is tinted green for money
 * rolled over from earlier days, or red for the part earlier overspending took away.
 */
export function BudgetRing({ left, budget, standard }: { left: number; budget: number; standard: number }) {
  const theme = useTheme();
  const fraction = budget > 0 ? Math.min(Math.max(left / budget, 0), 1) : 0;
  const over = left < 0;

  const scale = Math.max(budget, standard);
  const rollover = budget - standard;
  // Where the standard part ends on the arc; only drawn when rollover is visible (≥ 1% of the arc).
  const split = scale > 0 && Math.abs(rollover) / scale >= 0.01 && budget > 0 ? Math.min(budget, standard) / scale : null;
  const segmentColor = rollover > 0 ? theme.positive : theme.negative;

  // The fill is measured against the whole arc; its color still follows the share of today's budget left.
  const progress = useTween(scale > 0 ? fraction * (budget / scale) : 0, 1200);
  const color = colorFor(scale > 0 && budget > 0 ? (progress * scale) / budget : 0);
  const capStart = arcPoint(0, RADIUS);
  const capEnd = arcPoint(1, RADIUS);
  const capProgress = arcPoint(progress, RADIUS);
  const gapInner = split === null ? null : arcPoint(split, RADIUS - STROKE / 2 - 2);
  const gapOuter = split === null ? null : arcPoint(split, RADIUS + STROKE / 2 + 2);

  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}>
      <Svg width={SIZE} height={SIZE}>
        {/* Tinted background that shifts color with the ring. */}
        <Circle cx={CENTER} cy={CENTER} r={RADIUS - STROKE / 2 - 6} fill={color} fillOpacity={0.14} />
        <G transform={`rotate(135 ${CENTER} ${CENTER})`}>
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            stroke={theme.backgroundSelected}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${ARC} ${CIRCUMFERENCE}`}
          />
          {split !== null && (
            // Rolled-over (or taken-away) part of the track: butt start at the split, round end.
            // Opacity is on the group so the end dot doesn't double up where it overlaps the arc.
            <G opacity={0.3}>
              <Arc from={split} to={1} color={segmentColor} />
              <Circle cx={capEnd.x} cy={capEnd.y} r={STROKE / 2} fill={segmentColor} />
            </G>
          )}
          {progress > 0.001 && (
            <>
              {/* Standard part of the fill (butt ends; the caps are drawn as dots). */}
              <Arc from={0} to={split === null ? progress : Math.min(progress, split)} color={color} />
              <Circle cx={capStart.x} cy={capStart.y} r={STROKE / 2} fill={color} />
              {split !== null && progress > split ? (
                // Rolled-over part of the fill, lighter so the two parts read apart.
                <G opacity={ROLLOVER_OPACITY}>
                  <Arc from={split} to={progress} color={color} />
                  <Circle cx={capProgress.x} cy={capProgress.y} r={STROKE / 2} fill={color} />
                </G>
              ) : split !== null && split - progress < CAP_FRACTION ? null : (
                // Within a cap's width of the split the rounded end would poke past the gap, so it stays square.
                <Circle cx={capProgress.x} cy={capProgress.y} r={STROKE / 2} fill={color} />
              )}
            </>
          )}
          {gapInner && gapOuter && (
            <Line
              x1={gapInner.x}
              y1={gapInner.y}
              x2={gapOuter.x}
              y2={gapOuter.y}
              stroke={theme.backgroundElement}
              strokeWidth={5}
            />
          )}
        </G>
      </Svg>

      <View style={styles.center} pointerEvents="none">
        <ThemedText type="small" themeColor="textSecondary">
          {over ? 'Over today by' : 'Left today'}
        </ThemedText>
        <ThemedText
          style={[styles.amount, { color: over ? theme.negative : theme.text }]}
          adjustsFontSizeToFit
          numberOfLines={1}>
          {formatWholeMoney(Math.abs(left))}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          of {formatWholeMoney(budget)}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: SIZE,
    height: SIZE,
    alignSelf: 'center',
  },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: STROKE + Spacing.four,
  },
  amount: {
    fontFamily: Display.extraBold,
    fontSize: 60,
    lineHeight: 66,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
});
