import { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Field, MoneyField, Segmented, type TextInputRef } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { Display, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  expenseChoiceKey,
  expenseChoices,
  parseMoney,
  type ExpenseChoice,
  type Expense,
} from '@/lib/budget';
import { addDays, formatShortDate, isValidISODate } from '@/lib/dates';
import { useBudget } from '@/state/budget-context';

type Day = 'today' | 'yesterday';

/**
 * Adds an expense, or edits `expense` when given. Its fields start from `expense`, so give the sheet
 * a `key` that changes with the expense being edited.
 */
export function AddExpenseSheet({
  visible,
  onClose,
  expense,
}: {
  visible: boolean;
  onClose: () => void;
  expense?: Expense;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { data, summary, today, addExpense, updateExpense, removeExpense } = useBudget();
  const editing = expense !== undefined;

  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [description, setDescription] = useState(expense?.note ?? '');
  const [location, setLocation] = useState(expense?.location ?? '');
  const [day, setDay] = useState<Day>('today');
  const [date, setDate] = useState(expense?.date ?? today);
  /** An `ExpenseChoice` key: 'daily', 'excluded' or a variable expense id. */
  const [choiceKey, setChoiceKey] = useState(expense ? expenseChoiceKey(data, expense) : 'daily');
  const descriptionRef = useRef<TextInputRef>(null);
  const locationRef = useRef<TextInputRef>(null);

  const parsed = parseMoney(amount);
  const dateOk = !editing || isValidISODate(date);
  const valid = parsed !== null && parsed > 0 && dateOk;
  const yesterday = addDays(today, -1);
  const canLogYesterday = yesterday >= summary.period.start;
  // iOS shows a card-style sheet with its own top inset; other platforms are full screen.
  const isSheet = Platform.OS === 'ios';
  // The variable expenses offered are those of the expense's own month, so they follow its date.
  const expenseDate = editing ? date : day === 'yesterday' && canLogYesterday ? yesterday : today;
  const choices = expenseChoices(data, isValidISODate(expenseDate) ? expenseDate : today);
  // A variable expense missing from the new date's month falls back to Daily.
  const choice = choices.find((c) => c.key === choiceKey) ?? choices[0];
  const choiceHelp = (c: ExpenseChoice) =>
    c.kind === 'daily'
      ? "Comes out of this day's budget."
      : c.kind === 'assigned'
        ? `Drawn from the ${c.label} estimate for its month instead of this day's budget.`
        : "For big one-off purchases, like a flight. It's still listed but never counts toward your budget or savings.";

  const close = () => {
    setAmount('');
    setDescription('');
    setLocation('');
    setDay('today');
    setChoiceKey('daily');
    onClose();
  };

  const save = () => {
    if (!valid) return;
    const fields = {
      amount: parsed,
      note: description.trim(),
      location: location.trim(),
      ...choice.fields,
    };
    if (expense) updateExpense(expense.id, { ...fields, date });
    else addExpense({ ...fields, date: expenseDate });
    close();
  };

  const remove = () => {
    if (expense) removeExpense(expense.id);
    close();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={isSheet ? 'pageSheet' : 'fullScreen'}
      onRequestClose={close}>
      <View
        style={[
          styles.container,
          { backgroundColor: theme.background, paddingTop: isSheet ? Spacing.three : insets.top + Spacing.two },
        ]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={10}>
            <ThemedText themeColor="textSecondary">Cancel</ThemedText>
          </Pressable>
          <ThemedText type="smallBold" style={{ fontSize: 17 }}>
            {editing ? 'Edit expense' : 'New expense'}
          </ThemedText>
          <Pressable accessibilityRole="button" onPress={save} disabled={!valid} hitSlop={10}>
            <ThemedText style={{ color: theme.accent, fontWeight: 700, opacity: valid ? 1 : 0.4 }}>Save</ThemedText>
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + Spacing.four }]}>
          <View style={styles.field}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
              Amount
            </ThemedText>
            <MoneyField
              value={amount}
              onChangeText={setAmount}
              autoFocus={!editing}
              accessibilityLabel="Amount"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => descriptionRef.current?.focus()}
              style={styles.amountInput}
            />
          </View>

          <View style={styles.field}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
              Description
            </ThemedText>
            <Field
              ref={descriptionRef}
              value={description}
              onChangeText={setDescription}
              placeholder="e.g. Groceries"
              accessibilityLabel="Description"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => locationRef.current?.focus()}
            />
          </View>

          <View style={styles.field}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
              Location
            </ThemedText>
            <Field
              ref={locationRef}
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. Corner Market"
              accessibilityLabel="Location"
              returnKeyType="done"
              onSubmitEditing={save}
            />
          </View>

          <View style={styles.field}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
              Counts toward
            </ThemedText>
            <Segmented<string>
              value={choice.key}
              onChange={setChoiceKey}
              options={choices.map((c) => ({ value: c.key, label: c.label }))}
              wrap={choices.length > 3}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {choiceHelp(choice)}
            </ThemedText>
          </View>

          {editing && (
            <View style={styles.field}>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
                Date
              </ThemedText>
              <Field
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={10}
                accessibilityLabel="Date"
                style={!dateOk && date.length === 10 ? { borderColor: theme.negative } : undefined}
              />
            </View>
          )}

          {!editing && canLogYesterday && (
            <Segmented<Day>
              value={day}
              onChange={setDay}
              options={[
                { value: 'today', label: 'Today' },
                { value: 'yesterday', label: `Yesterday (${formatShortDate(yesterday)})` },
              ]}
            />
          )}

          <Button label={editing ? 'Save changes' : 'Add expense'} onPress={save} disabled={!valid} />
          {editing && <Button label="Delete expense" variant="secondary" onPress={remove} />}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  body: {
    padding: Spacing.three,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  field: {
    gap: Spacing.one,
  },
  label: {
    fontSize: 13,
  },
  amountInput: {
    fontFamily: Display.extraBold,
    fontSize: 36,
    paddingVertical: Spacing.three,
  },
});
