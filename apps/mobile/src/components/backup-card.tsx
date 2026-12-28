import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card } from '@/components/budget-ui';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  BACKUP_DUE_AFTER_DAYS,
  backupFileName,
  type BudgetData,
  daysBetween,
  expensesCsv,
  formatShortDate,
  parseBackup,
  parseData,
  serializeBackup,
  serializeData,
  spreadsheetFileName,
  summarizeBackup,
  unreadableDataFileName,
} from '@budget/core';
import { pickBackupFile, shareBackupFile, shareFile } from '@/lib/backup-file';
import { loadString, saveString } from '@/lib/storage';
import { useBudget } from '@/state/budget-context';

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
  const { data, today, replaceData, lastBackup, backupDue, markBackedUp, unreadableData, discardUnreadableData } =
    useBudget();
  const [unreadableExported, setUnreadableExported] = useState(false);
  const [beforeImport, setBeforeImport] = useState(loadBeforeImport);
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const exportBackup = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await shareBackupFile(backupFileName(today), serializeBackup(data, new Date().toISOString()));
      markBackedUp();
    } catch (e) {
      setMessage({ text: `Couldn't make the backup file. ${errorText(e)}`.trim(), error: true });
    } finally {
      setBusy(false);
    }
  };

  // Not a backup: it can't restore anything, so it doesn't clear "Backup due".
  const exportSpreadsheet = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await shareFile(spreadsheetFileName(today), expensesCsv(data), 'csv', 'Export expenses');
    } catch (e) {
      setMessage({ text: `Couldn't make the spreadsheet file. ${errorText(e)}`.trim(), error: true });
    } finally {
      setBusy(false);
    }
  };

  const exportUnreadable = async () => {
    if (!unreadableData) return;
    setBusy(true);
    setMessage(null);
    try {
      await shareFile(unreadableDataFileName(today), unreadableData, 'json', 'Save unreadable data');
      setUnreadableExported(true);
    } catch (e) {
      setMessage({ text: `Couldn't make the file. ${errorText(e)}`.trim(), error: true });
    } finally {
      setBusy(false);
    }
  };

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
  const dueText = backupDue
    ? `Backup due: export a backup file and keep it off this phone. ${lastBackupText}`
    : lastBackupText;

  return (
    <Card
      title="Backup"
      info={[
        'Your budget is stored only on this phone. If you lose the phone or delete the app, it is gone unless you have a backup file.',
        'Export saves all your data to one file. Keep it somewhere off the phone, such as iCloud Drive, Google Drive or an email to yourself.',
        'Import replaces everything in the app with the contents of a backup file. Until your next import, you can undo it.',
        `A backup is due when you have data and haven't made a backup file in ${BACKUP_DUE_AFTER_DAYS} days. The Budget tab shows a badge until you make one.`,
        'Export to spreadsheet makes a CSV file of every expense, for Numbers, Excel or Google Sheets. It is not a backup: nothing can be restored from it.',
      ]}>
      <ThemedText type={backupDue ? 'smallBold' : 'small'} style={{ color: backupDue ? theme.accent : theme.textSecondary }}>
        {dueText}
      </ThemedText>

      {unreadableData && (
        <View style={styles.confirm}>
          <ThemedText type="smallBold" style={{ color: theme.negative }}>
            {"Some saved data couldn't be read"}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            When the app last started, its saved data was damaged or came from a newer version of the app, so it started
            fresh. That data has been kept as it was. Export it and keep the file, so it can be recovered.
          </ThemedText>
          <View style={styles.buttons}>
            <View style={styles.button}>
              <Button label="Export unreadable data" onPress={exportUnreadable} disabled={busy} />
            </View>
            {unreadableExported && (
              <View style={styles.button}>
                <Button label="I've saved it, delete it" variant="secondary" onPress={discardUnreadableData} />
              </View>
            )}
          </View>
        </View>
      )}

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

      <Button label="Export to spreadsheet" variant="secondary" onPress={exportSpreadsheet} disabled={busy} />
      <ThemedText type="small" themeColor="textSecondary">
        {"A CSV file of every expense. It can't restore your data."}
      </ThemedText>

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

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : '';
}
