import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Display, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ExpenseChoice } from '@/lib/budget';
import { formatShortDate } from '@/lib/dates';
import { useBudget } from '@/state/budget-context';

/** Scrollable screen body that clears the status bar and the tab bar. */
export function Screen({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const top = Platform.OS === 'web' ? Spacing.six + Spacing.four : insets.top + Spacing.three;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[
        styles.content,
        { paddingTop: top, paddingBottom: insets.bottom + BottomTabInset + Spacing.five },
      ]}>
      <View style={styles.inner}>
        <SimulatedDateBanner />
        <View style={styles.header}>
          <ThemedText type="subtitle">{title}</ThemedText>
          {subtitle ? <ThemedText themeColor="textSecondary">{subtitle}</ThemedText> : null}
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

/** Developer tools: a reminder that the app's date has been moved away from the real date. */
function SimulatedDateBanner() {
  const theme = useTheme();
  const { today, dayOffset } = useBudget();
  if (dayOffset === 0) return null;
  return (
    <View style={[styles.banner, { borderColor: theme.negative }]}>
      <ThemedText type="small" style={{ color: theme.negative, fontSize: 12, lineHeight: 16 }}>
        🧪 Simulated date: {formatShortDate(today)} ({dayOffset > 0 ? '+' : ''}
        {dayOffset} days). Reset it in Budget → Developer tools.
      </ThemedText>
    </View>
  );
}

export function Card({
  title,
  info,
  children,
  style,
}: {
  title?: string;
  /**
   * A longer explanation, one string per paragraph, kept out of the card and shown in a popup
   * from an ⓘ button next to the title.
   */
  info?: string[];
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <ThemedView type="backgroundElement" style={[styles.card, style]}>
      {title ? (
        <View style={styles.cardHeader}>
          <ThemedText style={[styles.cardTitle, { flexShrink: 1 }]}>{title}</ThemedText>
          {info ? <InfoButton title={title} paragraphs={info} /> : null}
        </View>
      ) : null}
      {children}
    </ThemedView>
  );
}

/** An ⓘ button that opens `paragraphs` in a popup bubble; tapping anywhere closes it. */
function InfoButton({ title, paragraphs }: { title: string; paragraphs: string[] }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`About ${title}`}
        onPress={() => setOpen(true)}
        hitSlop={10}
        style={({ pressed }) => [styles.infoButton, { borderColor: theme.textSecondary, opacity: pressed ? 0.5 : 1 }]}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.infoGlyph}>
          i
        </ThemedText>
      </Pressable>
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close" style={styles.infoBackdrop} onPress={() => setOpen(false)}>
          <ThemedView type="backgroundSelected" style={[styles.infoBubble, { borderColor: theme.border }]}>
            <ThemedText style={styles.cardTitle}>{title}</ThemedText>
            {paragraphs.map((p) => (
              <ThemedText key={p} type="small" themeColor="textSecondary">
                {p}
              </ThemedText>
            ))}
            <ThemedText type="smallBold" style={{ color: theme.accent, alignSelf: 'flex-end' }}>
              Got it
            </ThemedText>
          </ThemedView>
        </Pressable>
      </Modal>
    </>
  );
}

/** A label on the left, a value on the right. */
export function Row({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary" style={{ flexShrink: 1 }}>
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={valueColor ? { color: valueColor } : undefined}>
        {value}
      </ThemedText>
    </View>
  );
}

export type TextInputRef = ComponentRef<typeof TextInput>;
type FieldProps = TextInputProps & { ref?: Ref<TextInputRef> };

export function Field(props: FieldProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textSecondary}
      {...props}
      style={[
        styles.input,
        { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
        props.style,
      ]}
    />
  );
}

export function MoneyField(props: FieldProps) {
  return <Field keyboardType="decimal-pad" inputMode="decimal" placeholder="0.00" {...props} />;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  wrap,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Wraps options onto more rows (up to three per row) instead of squeezing them into one. */
  wrap?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.segmented,
        wrap && styles.segmentedWrap,
        { borderColor: theme.border, backgroundColor: theme.background },
      ]}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[
              styles.segment,
              wrap && styles.segmentWrap,
              selected && { backgroundColor: theme.backgroundSelected },
            ]}>
            <ThemedText type={selected ? 'smallBold' : 'small'} themeColor={selected ? 'text' : 'textSecondary'}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const theme = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary
          ? { backgroundColor: theme.accent }
          : { backgroundColor: theme.background, borderColor: theme.border, borderWidth: 1 },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.7 },
      ]}>
      <ThemedText type="smallBold" style={{ color: primary ? theme.accentText : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** A horizontal bar filled to `value` (0–1). */
export function ProgressBar({ value, color, thin }: { value: number; color: string; thin?: boolean }) {
  const theme = useTheme();
  const pct = `${Math.round(Math.min(Math.max(value, 0), 1) * 100)}%` as const;
  return (
    <View
      style={[styles.track, { backgroundColor: theme.backgroundSelected, height: thin ? 4 : 10 }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.min(Math.max(value, 0), 1) * 100) }}>
      <View style={{ width: pct, height: '100%', backgroundColor: color, borderRadius: 999 }} />
    </View>
  );
}

/** What an expense counts toward, shown as a chip: its kind, and the label to show (e.g. "Groceries"). */
export type ExpenseTag = Pick<ExpenseChoice, 'kind' | 'label'>;

/**
 * A list row with a trailing remove button and, optionally, a chip showing what an expense counts
 * toward; tapping the chip changes it to `nextTag`.
 */
export function ItemRow({
  title,
  detail,
  amount,
  onRemove,
  tag,
  nextTag,
  onPressTag,
  onPress,
}: {
  title: string;
  detail?: string;
  amount: string;
  onRemove: () => void;
  tag?: ExpenseTag;
  /** What tapping the chip changes the expense to (for its accessibility label). */
  nextTag?: ExpenseTag;
  onPressTag?: () => void;
  /** Makes the title tappable (e.g. to edit the item). */
  onPress?: () => void;
}) {
  const theme = useTheme();
  const excluded = tag?.kind === 'excluded';
  return (
    <View style={[styles.itemRow, { borderColor: theme.border }]}>
      <Pressable
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={onPress ? `Edit ${title}` : undefined}
        onPress={onPress}
        style={({ pressed }) => ({ flex: 1, opacity: excluded ? 0.6 : pressed ? 0.6 : 1 })}>
        <ThemedText type="small">{title}</ThemedText>
        {detail ? (
          <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }}>
            {detail}
          </ThemedText>
        ) : null}
      </Pressable>
      {tag ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}: ${tag.label}.${nextTag ? ` Tap to change to ${nextTag.label}` : ''}`}
          disabled={!onPressTag}
          hitSlop={6}
          onPress={onPressTag}
          style={({ pressed }) => [
            styles.chip,
            tag.kind === 'excluded'
              ? { borderColor: theme.border, borderStyle: 'dashed' }
              : tag.kind === 'assigned'
                ? { borderColor: theme.textSecondary, backgroundColor: theme.background }
                : { borderColor: theme.accent, backgroundColor: theme.background },
            pressed && { opacity: 0.6 },
          ]}>
          <ThemedText
            type="small"
            numberOfLines={1}
            style={{
              fontSize: 11,
              lineHeight: 14,
              maxWidth: 110,
              color: tag.kind === 'daily' ? theme.accent : theme.textSecondary,
            }}>
            {tag.label}
          </ThemedText>
        </Pressable>
      ) : null}
      <ThemedText
        type="smallBold"
        style={excluded ? { textDecorationLine: 'line-through', color: theme.textSecondary } : undefined}>
        {amount}
      </ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${title}`}
        hitSlop={10}
        onPress={onRemove}
        style={({ pressed }) => [styles.remove, pressed && { opacity: 0.5 }]}>
        <ThemedText themeColor="textSecondary" style={{ fontSize: 18, lineHeight: 20 }}>
          ×
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    alignSelf: 'flex-start',
  },
  track: {
    alignSelf: 'stretch',
    borderRadius: 999,
    overflow: 'hidden',
  },
  content: {
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  inner: {
    flex: 1,
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  header: {
    gap: Spacing.half,
    marginBottom: Spacing.one,
  },
  card: {
    borderRadius: Spacing.four - Spacing.one,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  infoButton: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoGlyph: {
    fontSize: 13,
    lineHeight: 16,
  },
  infoBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  infoBubble: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Spacing.four - Spacing.one,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  cardTitle: {
    fontFamily: Display.bold,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two + Spacing.half,
    paddingHorizontal: Spacing.three - Spacing.one,
    paddingVertical: Spacing.two + Spacing.half,
    fontSize: 16,
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Spacing.two + Spacing.half,
    padding: Spacing.half,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  segmentedWrap: {
    flexWrap: 'wrap',
  },
  segmentWrap: {
    flexBasis: '30%',
    paddingHorizontal: Spacing.one,
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.three - Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two + Spacing.half,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  remove: {
    paddingHorizontal: Spacing.one,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
});
