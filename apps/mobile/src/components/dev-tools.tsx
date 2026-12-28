import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, MoneyField, Row } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  addDays,
  type BudgetData,
  buildScenario,
  DATA_VERSION,
  daysBetween,
  emptyBudgetData,
  formatLongDate,
  formatMoney,
  parseMoney,
  scenarioAvailable,
  type ScenarioId,
  SCENARIOS,
  upgradeData,
} from '@budget/core';
import { loadString, saveString } from '@/lib/storage';
import { useBudget } from '@/state/budget-context';

/** The developer tools' copy of the real data, with its data version (none before versioning). */
const BACKUP_KEY = 'dev-backup-v6';

type Backup = { savedAt: string; data: BudgetData };

function loadBackup(): Backup | null {
  try {
    const raw = loadString(BACKUP_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    const loaded = upgradeData(saved.data, saved.version ?? 1);
    return loaded.ok && typeof saved.savedAt === 'string' ? { savedAt: saved.savedAt, data: loaded.data } : null;
  } catch {
    return null;
  }
}

/**
 * Testing aids for development builds: move the app's date, simulate spending, load sample
 * scenarios and back up / restore real data. Render only when `__DEV__` is true.
 */
export function DevTools() {
  const theme = useTheme();
  const { data, today, realToday, dayOffset, setDayOffset, replaceData, addExpense, summary } = useBudget();
  const [spendText, setSpendText] = useState('');
  const [backup, setBackup] = useState(loadBackup);
  const [confirmErase, setConfirmErase] = useState(false);
  const spend = parseMoney(spendText) ?? 0;

  const saveBackup = (source: BudgetData) => {
    const next = { savedAt: new Date().toLocaleString(), data: source };
    saveString(BACKUP_KEY, JSON.stringify({ ...next, version: DATA_VERSION }));
    setBackup(next);
  };
  /** Keeps the user's real data safe the first time a tool overwrites it. */
  const ensureBackup = () => {
    if (!backup) saveBackup(data);
  };

  const advance = (days: number) => {
    if (days > 0 && spend > 0) {
      ensureBackup();
      for (let i = 0; i < days; i++) {
        addExpense({ date: addDays(today, i), amount: spend, note: 'Simulated spending', location: '' });
      }
    }
    setDayOffset(dayOffset + days);
  };

  const loadScenario = (id: ScenarioId) => {
    ensureBackup();
    replaceData(buildScenario(id, today));
  };

  const restore = () => {
    if (!backup) return;
    replaceData(backup.data);
    setDayOffset(0);
    saveString(BACKUP_KEY, '');
    setBackup(null);
  };

  const toPeriodEnd = daysBetween(today, summary.period.end);

  return (
    <Card title="🧪 Developer tools">
      <ThemedText type="small" themeColor="textSecondary">
        Only in development builds. Changes made while testing are saved like real data, so your
        data is backed up automatically the first time a tool changes it.
      </ThemedText>

      <View style={styles.section}>
        <ThemedText type="smallBold">Date</ThemedText>
        <Row label="App date" value={formatLongDate(today)} valueColor={dayOffset ? theme.negative : undefined} />
        <Row
          label="Real date"
          value={dayOffset === 0 ? 'same' : `${formatLongDate(realToday)} (${dayOffset > 0 ? '+' : ''}${dayOffset} days)`}
        />
        <View style={styles.inline}>
          <ThemedText type="small" style={{ flex: 1 }}>
            Spend on each day you skip past
          </ThemedText>
          <MoneyField value={spendText} onChangeText={setSpendText} style={{ width: 100 }} accessibilityLabel="Simulated spending per day" />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {spend > 0
            ? `Each day you move forward first logs ${formatMoney(spend)} of spending on it.`
            : 'Leave empty to skip days without spending anything.'}
        </ThemedText>
        <View style={styles.buttons}>
          <Tool label="◀ 1 day" onPress={() => advance(-1)} />
          <Tool label="Next day ▶" onPress={() => advance(1)} />
          <Tool label="+7 days" onPress={() => advance(7)} />
          <Tool
            label="To month end"
            disabled={toPeriodEnd <= 0}
            onPress={() => advance(toPeriodEnd)}
          />
          <Tool label="Next month" onPress={() => advance(toPeriodEnd + 1)} />
          <Tool label="Real date" disabled={dayOffset === 0} onPress={() => setDayOffset(0)} />
        </View>
      </View>

      <View style={styles.section}>
        <ThemedText type="smallBold">Scenarios</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Replace all data with a sample, built around the app date.
        </ThemedText>
        {SCENARIOS.map((s) => (
          <View key={s.id} style={styles.scenario}>
            <View style={{ flex: 1 }}>
              <ThemedText type="small">{s.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12, lineHeight: 16 }}>
                {s.description}
              </ThemedText>
            </View>
            <Tool label="Load" disabled={!scenarioAvailable(s.id, today)} onPress={() => loadScenario(s.id)} />
          </View>
        ))}
      </View>

      <View style={styles.section}>
        <ThemedText type="smallBold">Celebrations</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Forget which months and goals were celebrated, so any that qualify celebrate again.
        </ThemedText>
        <View style={styles.buttons}>
          <Tool
            label="Replay celebrations"
            onPress={() => replaceData({ ...data, celebratedMonths: [], celebratedGoals: [] })}
          />
        </View>
      </View>

      <View style={styles.section}>
        <ThemedText type="smallBold">Your data</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {backup ? `Backup saved ${backup.savedAt}.` : 'No backup yet.'}
        </ThemedText>
        <View style={styles.buttons}>
          <Tool label="Back up now" onPress={() => saveBackup(data)} />
          <Tool label="Restore backup & real date" disabled={!backup} onPress={restore} />
          <Tool
            label={confirmErase ? 'Tap again to erase everything' : 'Erase all data'}
            onPress={() => {
              if (!confirmErase) {
                setConfirmErase(true);
                return;
              }
              ensureBackup();
              replaceData(emptyBudgetData(today));
              setConfirmErase(false);
            }}
          />
        </View>
      </View>
    </Card>
  );
}

function Tool({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <View style={styles.tool}>
      <Button label={label} variant="secondary" onPress={onPress} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  tool: {
    flexGrow: 1,
  },
  scenario: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
