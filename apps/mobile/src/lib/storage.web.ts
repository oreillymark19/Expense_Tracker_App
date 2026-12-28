// On web, use localStorage directly instead of expo-sqlite (which needs WASM + COOP/COEP headers).
const hasStorage = () => typeof window !== 'undefined' && !!window.localStorage;

export function loadString(key: string): string | null {
  return hasStorage() ? window.localStorage.getItem(key) : null;
}

export function saveString(key: string, value: string): void {
  if (hasStorage()) window.localStorage.setItem(key, value);
}
