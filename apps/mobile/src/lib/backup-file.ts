// Saving and picking backup files on iOS and Android. The web version is backup-file.web.ts.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/**
 * Writes the backup to the cache and opens the share sheet, so the user can save it to Files,
 * iCloud Drive or Google Drive, or send it somewhere. Resolves when the sheet closes.
 */
export async function shareBackupFile(fileName: string, text: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(text);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save backup' });
}

/** Lets the user pick a file and returns its text, or null if they cancelled. */
export async function pickBackupFile(): Promise<string | null> {
  // Any type: backups saved to cloud drives don't always keep a JSON MIME type.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  return new File(result.assets[0].uri).text();
}
