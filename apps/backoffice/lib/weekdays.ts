/** ISO weekdays: 1 = Monday ... 7 = Sunday, matching workouts.day_of_week and
 *  Postgres extract(isodow). Index 0 is unused so the number is the index. */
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

export const WEEKDAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/* Dates move around as YYYY-MM-DD strings. `new Date('2026-11-14')` is parsed as
   midnight UTC, so for anyone west of Greenwich it renders as the 13th --
   building from local parts is the only way to keep a calendar honest. */

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromIso(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayIso(): string {
  return toIso(new Date());
}

/** ISO weekday of a YYYY-MM-DD string: 1 = Monday ... 7 = Sunday. */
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

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** "14 Nov" -- short enough to sit beside a weekday name. */
export function shortDate(value: string): string {
  const d = fromIso(value);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}
