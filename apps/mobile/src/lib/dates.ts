// Dates travel as YYYY-MM-DD strings. `new Date('2026-11-14')` is parsed as
// midnight UTC, which renders as the 13th for anyone west of Greenwich, so
// every conversion here goes through local date parts instead.

export const WEEKDAYS = [
  '',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function toIso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromIso(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso(): string {
  return toIso(new Date());
}

/** ISO weekday: 1 = Monday ... 7 = Sunday, matching workouts.day_of_week. */
export function isoDayOfWeek(value: string): number {
  const js = fromIso(value).getDay();
  return js === 0 ? 7 : js;
}

/** The seven dates of the week containing `value`, Monday first. */
export function weekDates(value: string): string[] {
  const base = fromIso(value);
  const monday = new Date(base);
  monday.setDate(base.getDate() - (isoDayOfWeek(value) - 1));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return toIso(d);
  });
}

export function shiftWeek(value: string, weeks: number): string {
  const d = fromIso(value);
  d.setDate(d.getDate() + weeks * 7);
  return toIso(d);
}

/** "14 Nov" */
export function shortDate(value: string): string {
  const d = fromIso(value);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}
