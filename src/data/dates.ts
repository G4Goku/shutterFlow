const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Date -> 2027-01-09, in the phone's own time zone. */
export function toIso(date: Date) {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const today = () => toIso(new Date());

/** 2027-01-09 -> Date at midday, so no time zone can move it to another day. */
export function fromIso(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export const dayOf = (iso: string) => String(Number(iso.slice(8, 10)));
export const monthOf = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1] ?? '';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Thursday, 31 Dec */
export const longDate = (iso: string) => `${DAYS[fromIso(iso).getDay()]}, ${dayOf(iso)} ${monthOf(iso)}`;

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
];
export const monthName = (iso: string) => MONTH_NAMES[fromIso(iso).getMonth()];
export const WEEK = DAYS.map((name) => name.slice(0, 3));

/** Every month has a number, and the next one is 1 more. */
export const monthNumber = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
export const monthStart = (number: number) => toIso(new Date(Math.floor(number / 12), number % 12, 1, 12));

/** The weeks of a month, Sunday first. The first and last can have days of the months beside it. */
export function weeksOf(first: string) {
  const date = fromIso(first);
  const [year, month] = [date.getFullYear(), date.getMonth()];
  const before = date.getDay();
  const count = Math.ceil((before + new Date(year, month + 1, 0).getDate()) / 7);
  return Array.from({ length: count }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => toIso(new Date(year, month, 1 - before + week * 7 + day, 12))));
}

/** Today, Tomorrow or In 9 days. For a date from today on. */
export function whenIs(iso: string, now = today()) {
  // Rounded, as a day can be 23 or 25 hours long where the clocks change.
  const days = Math.round((fromIso(iso).getTime() - fromIso(now).getTime()) / 86_400_000);
  return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
}

/** 9 Jan, or 9 Jan 2027 when it is not the current year. */
export function showDate(iso: string, now = today()) {
  const year = iso.slice(0, 4);
  return `${dayOf(iso)} ${monthOf(iso)}${year === now.slice(0, 4) ? '' : ` ${year}`}`;
}

/** Where an item stands: delivered, promised or neither. */
export function deliveryNote(item: { promised_on: string | null; delivered_on: string | null }) {
  if (item.delivered_on) return `Delivered ${showDate(item.delivered_on)}`;
  return item.promised_on ? `Promised by ${showDate(item.promised_on)}` : 'No promised date';
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toIso(fromIso(value)) === value;
}
