// Saving and picking backup files in the browser: a download, and the browser's file picker.
import * as DocumentPicker from 'expo-document-picker';

export async function shareBackupFile(fileName: string, text: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lets the user pick a file and returns its text, or null if they cancelled. */
export async function pickBackupFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', '.json'] });
  if (result.canceled) return null;
  const file = result.assets[0].file;
  return file ? file.text() : (await fetch(result.assets[0].uri)).text();
}
