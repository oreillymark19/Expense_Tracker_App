import Storage from 'expo-sqlite/kv-store';

export function loadString(key: string): string | null {
  return Storage.getItemSync(key);
}

export function saveString(key: string, value: string): void {
  Storage.setItemSync(key, value);
}
