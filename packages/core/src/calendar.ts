/** What a calendar shows at once: the days of a month, the months of a year, or twelve years. */
export type CalendarView = 'days' | 'months' | 'years';

export interface CalendarCell {
  /** The day this cell stands for, as `2024-03-05`. For a month or a year it is a day inside it. */
  date: string;
  /** True for the days before and after the month, which fill its first and last week. */
  outside: boolean;
}

const YEARS_SHOWN = 12;
const COLUMNS: Record<CalendarView, number> = { days: 7, months: 3, years: 3 };

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

function toKey(date: Date): string {
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`;
}

/** A day as a UTC date, so that no time zone or clock change can shift it. */
function utc(year: number, month: number, day: number): Date {
  const date = new Date(0);
  // The Date constructor reads the years 0 to 99 as 1900 to 1999. This does not.
  date.setUTCFullYear(year, month, day);
  return date;
}

function parts(key: string): [year: number, month: number, day: number] {
  return [Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10))];
}

/** Days stay within the years 1 to 9999, which are the ones that can be written with four digits. */
function within(date: Date): string {
  const year = date.getUTCFullYear();
  if (year < 1) return '0001-01-01';
  if (year > 9999) return '9999-12-31';
  return toKey(date);
}

/**
 * Reads a typed date: year, month and day in that order, as `2024-03-05`, `2024/3/5`, `2024.3.5` or
 * `20240305`. Gives null for anything else, and for a day that does not exist.
 */
export function parseDateKey(text: string): string | null {
  const match =
    /^\s*(\d{4})([-/.])(\d{1,2})\2(\d{1,2})\s*$/.exec(text) ?? /^\s*(\d{4})()(\d{2})(\d{2})\s*$/.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[3]) - 1, Number(match[4])];
  const date = utc(year, month, day);
  // The 30th of February would roll over into March.
  if (year < 1 || date.getUTCMonth() !== month || date.getUTCDate() !== day) return null;
  return toKey(date);
}

/** Moves a day by whole days. */
export function addDays(key: string, days: number): string {
  const [year, month, day] = parts(key);
  return within(utc(year, month, day + days));
}

/** Moves a day by whole months. The 31st becomes the last day of a shorter month. */
export function addMonths(key: string, months: number): string {
  const [year, month, day] = parts(key);
  const last = utc(year, month + months + 1, 0).getUTCDate();
  return within(utc(year, month + months, Math.min(day, last)));
}

/** The rows of cells a calendar shows around a day. A week starts with `firstDay`, 0 being Sunday. */
export function calendarRows(view: CalendarView, key: string, firstDay = 1): CalendarCell[][] {
  const [year, month] = parts(key);
  const cells: CalendarCell[] = [];
  if (view === 'days') {
    const first = utc(year, month, 1);
    const before = (first.getUTCDay() - firstDay + 7) % 7;
    // Always six weeks, so the calendar keeps its height from one month to the next.
    for (let i = 0; i < 42; i++) {
      const date = utc(year, month, 1 - before + i);
      cells.push({ date: within(date), outside: date.getUTCMonth() !== month });
    }
  } else if (view === 'months') {
    for (let i = 0; i < 12; i++) cells.push({ date: addMonths(key, i - month), outside: false });
  } else {
    const start = year - (year % YEARS_SHOWN);
    for (let i = 0; i < YEARS_SHOWN; i++) {
      cells.push({ date: addMonths(key, (start + i - year) * 12), outside: start + i < 1 || start + i > 9999 });
    }
  }
  const rows: CalendarCell[][] = [];
  for (let i = 0; i < cells.length; i += COLUMNS[view]) rows.push(cells.slice(i, i + COLUMNS[view]));
  return rows;
}

/** Whether two days fall in the same cell of a calendar. */
export function isSameCalendarCell(view: CalendarView, a: string, b: string): boolean {
  const length = view === 'days' ? 10 : view === 'months' ? 7 : 4;
  return a.slice(0, length) === b.slice(0, length);
}

/** Where a key moves the focus of a calendar, or null for a key that does not move it. */
export function moveInCalendar(
  view: CalendarView,
  key: string,
  pressed: string,
  options: { shift?: boolean; firstDay?: number; rtl?: boolean } = {}
): string | null {
  const step = (count: number) =>
    view === 'days' ? addDays(key, count) : addMonths(key, view === 'months' ? count : count * 12);
  const page = view === 'days' ? (options.shift ? 12 : 1) : view === 'months' ? 12 : YEARS_SHOWN * 12;
  switch (pressed) {
    case 'ArrowLeft':
      return step(options.rtl ? 1 : -1);
    case 'ArrowRight':
      return step(options.rtl ? -1 : 1);
    case 'ArrowUp':
      return step(-COLUMNS[view]);
    case 'ArrowDown':
      return step(COLUMNS[view]);
    case 'PageUp':
      return addMonths(key, -page);
    case 'PageDown':
      return addMonths(key, page);
    case 'Home':
    case 'End': {
      const row = calendarRows(view, key, options.firstDay).find((cells) =>
        cells.some((cell) => isSameCalendarCell(view, cell.date, key))
      );
      return (pressed === 'Home' ? row?.[0] : row?.[row.length - 1])?.date ?? null;
    }
    default:
      return null;
  }
}
