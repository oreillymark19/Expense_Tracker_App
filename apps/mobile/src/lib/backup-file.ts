// Sharing exported files (backups, the spreadsheet export) and picking backup files to import.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const FILE_TYPES = {
  json: { mimeType: 'application/json', UTI: 'public.json' },
  csv: { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' },
};

/**
 * Writes a file to the cache and opens the share sheet, so the user can save it to Files,
 * iCloud Drive or Google Drive, or send it somewhere (such as Gmail). Resolves when the sheet
 * closes; iOS doesn't say whether the file was actually saved or sent.
 */
export async function shareFile(fileName: string, text: string, type: keyof typeof FILE_TYPES, title: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(text);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { ...FILE_TYPES[type], dialogTitle: title });
}

/** Shares a backup file (see `shareFile`). */
export function shareBackupFile(fileName: string, text: string): Promise<void> {
  return shareFile(fileName, text, 'json', 'Save backup');
}

/** Lets the user pick a file and returns its text, or null if they cancelled. */
export async function pickBackupFile(): Promise<string | null> {
  // Any type: backups saved to cloud drives don't always keep a JSON MIME type.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  return new File(result.assets[0].uri).text();
}
