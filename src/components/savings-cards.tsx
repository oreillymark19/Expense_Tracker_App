import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Field, MoneyField, ProgressBar } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { Display, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney, parseMoney, type Goal } from '@/lib/budget';
import { formatShortDate, isValidISODate, parseISODate } from '@/lib/dates';
import { INVESTMENT_RATE, type GoalProgress, type Savings } from '@/lib/savings';
import { useBudget } from '@/state/budget-context';

const GOAL_EMOJI = ['✈️', '🚗', '🏠', '🛋️', '📱', '💻', '🎸', '🎁', '💍', '🎓', '🐶', '🌴'];

/** Where today's net would land if the day ended now (negative = taken back out). */
export function TodayPending({ invested, goals }: { invested: number; goals: number }) {
  const losing = invested + goals < 0;
  return (
    <Card style={{ gap: Spacing.two }}>
      <ThemedText type="small" themeColor="textSecondary">
        {losing ? "If today ends now, overspending takes back" : 'If today ends now'}
      </ThemedText>
      <View style={styles.pair}>
        <Split emoji="📈" label={losing ? 'from investments' : 'to investments'} value={invested} />
        {Math.abs(goals) > 0.005 && <Split emoji="🎯" label={losing ? 'from goals' : 'to goals'} value={goals} />}
      </View>
    </Card>
  );
}

function Split({ emoji, label, value }: { emoji: string; label: string; value: number }) {
  const theme = useTheme();
  return (
    <View style={styles.split}>
      <ThemedText style={{ fontSize: 22, lineHeight: 28 }}>{emoji}</ThemedText>
      <View>
        <ThemedText
          type="smallBold"
          style={{ color: value < 0 ? theme.negative : theme.positive, fontSize: 18, lineHeight: 22 }}>
          {value < 0 ? '−' : '+'}
          {formatMoney(Math.abs(value))}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }}>
          {label}
        </ThemedText>
      </View>
    </View>
  );
}

export function InvestmentCard({ savings }: { savings: Savings }) {
  const theme = useTheme();
  const month = savings.currentMonth;
  const pct = Math.round(INVESTMENT_RATE * 100);
  const left = Math.max(month.target - month.invested, 0);
  const history = savings.months.slice(-6);

  return (
    <Card title="Savings & investments">
      <ThemedText style={[styles.total, savings.periodInvested < 0 && { color: theme.negative }]}>
        {formatMoney(savings.periodInvested)}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        This pay period ({formatShortDate(savings.period.start)} – {formatShortDate(savings.period.end)}). It
        starts again from $0 when the next period begins.
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Half of every dollar you don&apos;t spend is moved here at the end of each day, plus the
        other half whenever no goal can take it. Overspending takes money back the same way.
      </ThemedText>

      <View style={styles.monthHeader}>
        <ThemedText type="smallBold">This month</ThemedText>
        <ThemedText type="smallBold" style={{ color: month.reached ? theme.positive : theme.text }}>
          {formatMoney(month.invested)} / {formatMoney(month.target)}
        </ThemedText>
      </View>
      <ProgressBar value={month.target > 0 ? month.invested / month.target : 0} color={theme.positive} />
      <ThemedText type="small" themeColor="textSecondary">
        {savings.monthlyIncome === 0
          ? 'Add your income on the Budget tab to set a monthly target.'
          : month.reached
            ? `🎉 Target reached: ${pct}% of your income is put to work this month.`
            : `${formatMoney(left)} to go to reach ${pct}% of your income (ends ${formatShortDate(month.end)}).`}
      </ThemedText>
      {month.outOfReach && (
        <Warning>
          Out of reach this month: even spending nothing more, at most {formatMoney(month.maxStillPossible)} more
          can be invested before {formatShortDate(month.end)}.
        </Warning>
      )}

      {history.length > 1 && (
        <View style={styles.months}>
          {history.map((m) => (
            <View key={m.start} style={styles.monthChip}>
              <View
                style={[
                  styles.monthDot,
                  m.reached
                    ? { backgroundColor: theme.positive }
                    : { borderWidth: 2, borderColor: m.current ? theme.textSecondary : theme.border },
                ]}>
                {m.reached && <ThemedText style={{ color: theme.accentText, fontSize: 11, lineHeight: 14 }}>✓</ThemedText>}
              </View>
              <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11, lineHeight: 14 }}>
                {parseISODate(m.end).toLocaleDateString(undefined, { month: 'short' })}
              </ThemedText>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

export function GoalsCard({ savings }: { savings: Savings }) {
  const theme = useTheme();
  const { removeGoal, purchaseGoal, setGoalShare, splitGoalsEvenly } = useBudget();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const { activeGoals, purchasedGoals, shareTotal } = savings;
  const sharesOff = activeGoals.length > 1 && shareTotal !== 100;

  return (
    <Card title="Savings goals">
      <ThemedText style={styles.total}>{formatMoney(savings.goalFund)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {activeGoals.length === 0
          ? 'No goals yet, so all of your unspent money goes to investments. Add a goal to put half of it toward something you want.'
          : 'The other half of your unspent money is divided between your goals by their share. A full or paused (0%) goal passes its part to the others; if none can take it, it goes to investments.'}
      </ThemedText>

      {activeGoals.map((g) =>
        editingId === g.goal.id ? (
          <GoalForm key={g.goal.id} goal={g.goal} onDone={() => setEditingId(null)} />
        ) : removingId === g.goal.id ? (
          <RemoveGoalPanel
            key={g.goal.id}
            progress={g}
            others={activeGoals.filter((o) => o.goal.id !== g.goal.id)}
            onRemove={(movedTo) => {
              removeGoal(g.goal.id, movedTo);
              setRemovingId(null);
            }}
            onCancel={() => setRemovingId(null)}
          />
        ) : (
          <GoalRow
            key={g.goal.id}
            progress={g}
            onEdit={() => setEditingId(g.goal.id)}
            onShare={(share) => setGoalShare(g.goal.id, share)}
            onBuy={() => purchaseGoal(g.goal.id)}
            // Only ask where the money goes when there is some.
            onRemove={() => (g.funded > 0.005 ? setRemovingId(g.goal.id) : removeGoal(g.goal.id))}
          />
        ),
      )}

      {activeGoals.length > 1 && (
        <View style={styles.shareFooter}>
          <ThemedText type="small" style={{ flex: 1, color: sharesOff ? theme.negative : theme.textSecondary }}>
            Shares add up to {shareTotal}%{sharesOff ? ', so they are scaled to 100%' : ''}.
          </ThemedText>
          <Pressable accessibilityRole="button" onPress={splitGoalsEvenly} hitSlop={8}>
            <ThemedText type="smallBold" style={{ color: theme.accent, fontSize: 13 }}>
              Split evenly
            </ThemedText>
          </Pressable>
        </View>
      )}

      {adding ? (
        <GoalForm onDone={() => setAdding(false)} />
      ) : (
        <Button label="+  New goal" variant="secondary" onPress={() => setAdding(true)} />
      )}

      {purchasedGoals.length > 0 && (
        <View style={{ gap: Spacing.one, marginTop: Spacing.two }}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            Bought
          </ThemedText>
          {purchasedGoals.map(({ goal, funded }) => (
            <View key={goal.id} style={styles.boughtRow}>
              <ThemedText type="small" style={{ flex: 1 }}>
                {goal.emoji} {goal.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatMoney(funded)} · {formatShortDate(goal.purchasedOn!)}
              </ThemedText>
              <IconButton label="×" accessibilityLabel={`Remove ${goal.name}`} onPress={() => removeGoal(goal.id)} />
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

type MoveChoice = 'shares' | 'even' | 'investments' | `goal:${string}`;

/** Asks where a goal's saved money should go before removing it. */
function RemoveGoalPanel({
  progress,
  others,
  onRemove,
  onCancel,
}: {
  progress: GoalProgress;
  /** The other active goals. */
  others: GoalProgress[];
  onRemove: (movedTo: Record<string, number>) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const { goal, funded } = progress;
  // Full goals can't take more, so only offer the ones with room.
  const withRoom = others.filter((o) => !o.complete);
  const sharesTotal = withRoom.reduce((sum, o) => sum + o.goal.share, 0);

  const options: { value: MoveChoice; label: string; detail?: string }[] = [];
  if (withRoom.length > 1 && sharesTotal > 0) {
    options.push({
      value: 'shares',
      label: 'Other goals, by their shares',
      detail: withRoom
        .filter((o) => o.goal.share > 0)
        .map((o) => `${o.goal.emoji} ${formatMoney((funded * o.goal.share) / sharesTotal)}`)
        .join(' · '),
    });
  }
  if (withRoom.length > 1) {
    options.push({
      value: 'even',
      label: 'Split evenly between other goals',
      detail: withRoom.map((o) => `${o.goal.emoji} ${formatMoney(funded / withRoom.length)}`).join(' · '),
    });
  }
  for (const o of withRoom) {
    options.push({
      value: `goal:${o.goal.id}`,
      label: `All to ${o.goal.emoji} ${o.goal.name}`,
      detail: `${formatMoney(o.goal.target - o.funded)} until it's full`,
    });
  }
  options.push({ value: 'investments', label: '📈 Investments' });

  const [choice, setChoice] = useState<MoveChoice>(options[0].value);

  const movedTo = (): Record<string, number> => {
    if (choice === 'shares') return Object.fromEntries(withRoom.map((o) => [o.goal.id, o.goal.share]));
    if (choice === 'even') return Object.fromEntries(withRoom.map((o) => [o.goal.id, 1]));
    if (choice.startsWith('goal:')) return { [choice.slice('goal:'.length)]: 1 };
    return {};
  };

  return (
    <View style={[styles.goal, { borderColor: theme.negative, backgroundColor: theme.background }]}>
      <ThemedText type="smallBold">
        Remove {goal.emoji} {goal.name}?
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        It has {formatMoney(funded)} saved. Where should that money go?
      </ThemedText>
      <View style={{ gap: Spacing.one }}>
        {options.map((o) => {
          const selected = o.value === choice;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setChoice(o.value)}
              style={[
                styles.choice,
                { borderColor: selected ? theme.accent : theme.border },
                selected && { backgroundColor: theme.backgroundSelected },
              ]}>
              <View style={[styles.radio, { borderColor: selected ? theme.accent : theme.border }]}>
                {selected && <View style={[styles.radioDot, { backgroundColor: theme.accent }]} />}
              </View>
              <View style={{ flex: 1 }}>
                <ThemedText type={selected ? 'smallBold' : 'small'}>{o.label}</ThemedText>
                {o.detail ? (
                  <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }}>
                    {o.detail}
                  </ThemedText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {choice !== 'investments' && (
        <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }}>
          Anything a goal can&apos;t hold once it&apos;s full goes to the others, then to investments.
        </ThemedText>
      )}
      <View style={styles.inline}>
        <View style={{ flex: 1 }}>
          <Button label="Cancel" variant="secondary" onPress={onCancel} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Remove goal" onPress={() => onRemove(movedTo())} />
        </View>
      </View>
    </View>
  );
}

const SHARE_STEP = 5;

function GoalRow({
  progress,
  onEdit,
  onShare,
  onBuy,
  onRemove,
}: {
  progress: GoalProgress;
  onEdit: () => void;
  onShare: (share: number) => void;
  onBuy: () => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const { goal, funded, complete, status, perDayNeeded, maxPerDay, earliestDate } = progress;
  // Snap to the step grid so an uneven share (e.g. 33) moves to 30 / 35.
  const down = Math.max(0, Math.ceil(goal.share / SHARE_STEP) * SHARE_STEP - SHARE_STEP);
  const up = Math.min(100, Math.floor(goal.share / SHARE_STEP) * SHARE_STEP + SHARE_STEP);
  const pct = `${Math.round((funded / goal.target) * 100)}%`;
  const by = goal.targetDate ? formatShortDate(goal.targetDate) : '';

  let detail: string;
  let warning: string | null = null;
  switch (status) {
    case 'complete':
      detail = 'Ready to buy!';
      break;
    case 'paused':
      detail = `${pct} · paused`;
      break;
    case 'overdue':
      detail = pct;
      warning = `The target date (${by}) has passed. Edit the goal to set a new one.`;
      break;
    case 'unreachable':
      detail = pct;
      warning =
        maxPerDay <= 0
          ? 'Unreachable: there is no discretionary money left over to save, so this goal can’t grow.'
          : `Unreachable by ${by}: it needs ${formatMoney(perDayNeeded ?? 0)}/day, but at its current share it can get at most ${formatMoney(maxPerDay)}/day even if you spend nothing. Raise its share, lower the target or move the date.`;
      break;
    default:
      detail = goal.targetDate
        ? `${pct} · ${formatMoney(perDayNeeded ?? 0)}/day to make ${by}`
        : earliestDate
          ? `${pct} · ${formatShortDate(earliestDate)} at the earliest`
          : pct;
  }

  return (
    <View style={[styles.goal, { borderColor: complete ? theme.positive : theme.border, backgroundColor: theme.background }]}>
      <View style={styles.goalTop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${goal.name}`}
          onPress={onEdit}
          style={({ pressed }) => [styles.goalTitle, pressed && { opacity: 0.6 }]}>
          <ThemedText style={{ fontSize: 28, lineHeight: 34 }}>{goal.emoji}</ThemedText>
          <View style={{ flex: 1 }}>
            <ThemedText type="smallBold">{goal.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }}>
              {formatMoney(funded)} of {formatMoney(goal.target)} · tap to edit
            </ThemedText>
          </View>
        </Pressable>
        <IconButton label="×" accessibilityLabel={`Remove ${goal.name}`} onPress={onRemove} />
      </View>
      <ProgressBar value={funded / goal.target} color={complete ? theme.positive : theme.accent} />
      <View style={styles.goalBottom}>
        <ThemedText
          type="small"
          style={{ flex: 1, fontSize: 12, lineHeight: 16, color: complete ? theme.positive : theme.textSecondary }}>
          {detail}
        </ThemedText>
        {funded > 0 && (
          <Pressable accessibilityRole="button" onPress={onBuy} hitSlop={8}>
            <ThemedText type="smallBold" style={{ color: theme.accent, fontSize: 13 }}>
              {complete ? 'Mark bought' : 'Bought it early'}
            </ThemedText>
          </Pressable>
        )}
      </View>
      {warning && <Warning>{warning}</Warning>}
      {!complete && (
        <View style={[styles.shareRow, { borderColor: theme.border }]}>
          <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
            Share of goal savings
          </ThemedText>
          <StepButton label="−" accessibilityLabel={`Lower ${goal.name} share`} disabled={goal.share <= 0} onPress={() => onShare(down)} />
          <ThemedText type="smallBold" style={styles.shareValue}>
            {goal.share}%
          </ThemedText>
          <StepButton label="+" accessibilityLabel={`Raise ${goal.name} share`} disabled={goal.share >= 100} onPress={() => onShare(up)} />
        </View>
      )}
    </View>
  );
}

/** A red-tinted note for something that needs the user's attention. */
function Warning({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.warning, { borderColor: theme.negative }]}>
      <ThemedText type="small" style={{ color: theme.negative, fontSize: 12, lineHeight: 17 }}>
        ⚠️ {children}
      </ThemedText>
    </View>
  );
}

function StepButton({
  label,
  accessibilityLabel,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.stepButton,
        { borderColor: theme.border, opacity: disabled ? 0.3 : pressed ? 0.5 : 1 },
      ]}>
      <ThemedText style={{ fontSize: 18, lineHeight: 20 }}>{label}</ThemedText>
    </Pressable>
  );
}

/** Adds a goal, or edits `goal` when given. */
function GoalForm({ goal, onDone }: { goal?: Goal; onDone: () => void }) {
  const theme = useTheme();
  const { addGoal, updateGoal } = useBudget();
  const [emoji, setEmoji] = useState(goal?.emoji ?? GOAL_EMOJI[0]);
  const [name, setName] = useState(goal?.name ?? '');
  const [amount, setAmount] = useState(goal ? String(goal.target) : '');
  const [date, setDate] = useState(goal?.targetDate ?? '');
  const target = parseMoney(amount);
  const dateOk = date === '' || isValidISODate(date);
  const valid = name.trim() !== '' && target !== null && target > 0 && dateOk;
  // Keep a custom emoji that isn't one of the presets selectable.
  const choices = goal && !GOAL_EMOJI.includes(goal.emoji) ? [goal.emoji, ...GOAL_EMOJI] : GOAL_EMOJI;

  const save = () => {
    if (!valid) return;
    const changes = { name: name.trim(), emoji, target, targetDate: date || undefined };
    if (goal) updateGoal(goal.id, changes);
    else addGoal(changes);
    onDone();
  };

  return (
    <View style={[styles.goal, { borderColor: theme.accent, backgroundColor: theme.background }]}>
      <ThemedText type="smallBold">{goal ? 'Edit goal' : 'New goal'}</ThemedText>
      <View style={styles.emojiGrid}>
        {choices.map((e) => (
          <Pressable
            key={e}
            accessibilityRole="button"
            accessibilityState={{ selected: e === emoji }}
            onPress={() => setEmoji(e)}
            style={[styles.emojiOption, e === emoji && { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText style={{ fontSize: 22, lineHeight: 28 }}>{e}</ThemedText>
          </Pressable>
        ))}
      </View>
      <View style={styles.inline}>
        <Field value={name} onChangeText={setName} placeholder="e.g. Trip to Japan" style={{ flex: 1 }} accessibilityLabel="Goal name" />
        <MoneyField value={amount} onChangeText={setAmount} style={{ width: 110 }} accessibilityLabel="Goal amount" />
      </View>
      <Field
        value={date}
        onChangeText={setDate}
        placeholder="Target date, optional (YYYY-MM-DD)"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={10}
        accessibilityLabel="Target date"
        style={!dateOk && date.length === 10 ? { borderColor: theme.negative } : undefined}
      />
      <View style={styles.inline}>
        <View style={{ flex: 1 }}>
          <Button label="Cancel" variant="secondary" onPress={onDone} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={goal ? 'Save' : 'Add goal'} onPress={save} disabled={!valid} />
        </View>
      </View>
    </View>
  );
}

function IconButton({
  label,
  accessibilityLabel,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.2 : pressed ? 0.5 : 1 }]}>
      <ThemedText themeColor="textSecondary" style={{ fontSize: 17, lineHeight: 20 }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pair: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  split: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  total: {
    fontFamily: Display.extraBold,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  months: {
    flexDirection: 'row',
    gap: Spacing.three,
    marginTop: Spacing.one,
  },
  monthChip: {
    alignItems: 'center',
    gap: Spacing.half,
  },
  monthDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goal: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three - Spacing.one,
    gap: Spacing.two,
  },
  goalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  goalTitle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  warning: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two,
  },
  goalBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderTopWidth: 1,
    paddingTop: Spacing.two,
  },
  shareValue: {
    minWidth: 44,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  stepButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  boughtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  iconButton: {
    width: 26,
    alignItems: 'center',
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  emojiOption: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
