/** A calendar date in the device's local time zone, formatted `YYYY-MM-DD`. */
export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(date: Date): ISODate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO(): ISODate {
  return toISODate(new Date());
}

export function parseISODate(value: ISODate): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toISODate(parseISODate(value)) === value;
}

export function addDays(value: ISODate, days: number): ISODate {
  const d = parseISODate(value);
  return toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
}

/** The 1st of the calendar month containing `value`. */
export function startOfMonth(value: ISODate): ISODate {
  const d = parseISODate(value);
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
}

/** The last day of the calendar month containing `value`. */
export function endOfMonth(value: ISODate): ISODate {
  const d = parseISODate(value);
  // Day 0 of the next month is the last day of this one.
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/** Whole days from `from` to `to` (negative if `to` is earlier). DST-safe. */
export function daysBetween(from: ISODate, to: ISODate): number {
  const [ay, am, ad] = from.split('-').map(Number);
  const [by, bm, bd] = to.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

export function formatShortDate(value: ISODate): string {
  return parseISODate(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatLongDate(value: ISODate): string {
  return parseISODate(value).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}
