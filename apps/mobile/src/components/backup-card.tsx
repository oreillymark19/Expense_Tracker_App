import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  backupFileName,
  type BudgetData,
  daysBetween,
  formatShortDate,
  parseBackup,
  parseData,
  serializeBackup,
  serializeData,
  summarizeBackup,
} from '@budget/core';
import { pickBackupFile, shareBackupFile } from '@/lib/backup-file';
import { loadString, saveString } from '@/lib/storage';
import { useBudget } from '@/state/budget-context';

/** The app date the last backup file was made. */
const LAST_BACKUP_KEY = 'last-backup-v1';
/** The data as it was before the last import, so the import can be undone. */
const BEFORE_IMPORT_KEY = 'before-import-v1';

type Pending = { data: BudgetData; exportedAt: string };

function loadBeforeImport(): BudgetData | null {
  try {
    const raw = loadString(BEFORE_IMPORT_KEY);
    if (!raw) return null;
    const loaded = parseData(raw);
    return loaded.ok ? loaded.data : null;
  } catch {
    return null;
  }
}

function describe(data: BudgetData): string {
  const { expenseCount, latestExpenseDate } = summarizeBackup(data);
  if (expenseCount === 0) return 'no expenses';
  const count = `${expenseCount} expense${expenseCount === 1 ? '' : 's'}`;
  return latestExpenseDate ? `${count}, the latest on ${formatShortDate(latestExpenseDate)}` : count;
}

/**
 * Exporting all data to a JSON file and importing it again. The phone holds the only copy of the
 * budget, so this is the user's backup.
 */
export function BackupCard() {
  const theme = useTheme();
  const { data, today, replaceData } = useBudget();
  const [lastBackup, setLastBackup] = useState(() => loadString(LAST_BACKUP_KEY) || null);
  const [beforeImport, setBeforeImport] = useState(loadBeforeImport);
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const exportBackup = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await shareBackupFile(backupFileName(today), serializeBackup(data, new Date().toISOString()));
      saveString(LAST_BACKUP_KEY, today);
      setLastBackup(today);
    } catch (e) {
      setMessage({ text: `Couldn't make the backup file. ${e instanceof Error ? e.message : ''}`.trim(), error: true });
    } finally {
      setBusy(false);
    }
  };

  // Not marked busy: in a browser, cancelling the file picker never resolves the promise.
  const chooseFile = async () => {
    setMessage(null);
    try {
      const text = await pickBackupFile();
      if (text === null) return;
      const parsed = parseBackup(text);
      if (parsed.ok) setPending({ data: parsed.data, exportedAt: parsed.exportedAt });
      else setMessage({ text: parsed.error, error: true });
    } catch {
      setMessage({ text: "Couldn't open that file.", error: true });
    }
  };

  const confirmImport = () => {
    if (!pending) return;
    saveString(BEFORE_IMPORT_KEY, serializeData(data));
    setBeforeImport(data);
    replaceData(pending.data);
    setPending(null);
    setMessage({ text: 'Backup imported.' });
  };

  const undoImport = () => {
    if (!beforeImport) return;
    replaceData(beforeImport);
    saveString(BEFORE_IMPORT_KEY, '');
    setBeforeImport(null);
    setMessage({ text: 'Import undone: your earlier data is back.' });
  };

  const daysSince = lastBackup ? daysBetween(lastBackup, today) : null;
  const lastBackupText =
    daysSince === null
      ? 'No backup file made yet.'
      : `Last backup file made ${daysSince <= 0 ? 'today' : daysSince === 1 ? 'yesterday' : `${daysSince} days ago`}.`;

  return (
    <Card
      title="Backup"
      info={[
        'Your budget is stored only on this phone. If you lose the phone or delete the app, it is gone unless you have a backup file.',
        'Export saves all your data to one file. Keep it somewhere off the phone, such as iCloud Drive, Google Drive or an email to yourself.',
        'Import replaces everything in the app with the contents of a backup file. Until your next import, you can undo it.',
      ]}>
      <ThemedText
        type="small"
        style={{ color: daysSince === null || daysSince > 30 ? theme.accent : theme.textSecondary }}>
        {lastBackupText}
      </ThemedText>

      {pending ? (
        <View style={styles.confirm}>
          <ThemedText type="smallBold">Replace all your data with this backup?</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            The backup from {new Date(pending.exportedAt).toLocaleString()} has {describe(pending.data)}. You now have{' '}
            {describe(data)}, which will be replaced.
          </ThemedText>
          <View style={styles.buttons}>
            <View style={styles.button}>
              <Button label="Replace my data" onPress={confirmImport} />
            </View>
            <View style={styles.button}>
              <Button label="Cancel" variant="secondary" onPress={() => setPending(null)} />
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.buttons}>
          <View style={styles.button}>
            <Button label="Export backup file" onPress={exportBackup} disabled={busy} />
          </View>
          <View style={styles.button}>
            <Button label="Import backup file" variant="secondary" onPress={chooseFile} disabled={busy} />
          </View>
        </View>
      )}

      {message && (
        <ThemedText type="small" style={{ color: message.error ? theme.negative : theme.positive }}>
          {message.text}
        </ThemedText>
      )}

      {beforeImport && !pending && <Button label="Undo last import" variant="secondary" onPress={undoImport} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  confirm: {
    gap: Spacing.two,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  button: {
    flexGrow: 1,
    flexBasis: 140,
  },
});
