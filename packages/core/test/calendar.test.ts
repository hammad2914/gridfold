import { describe, expect, it } from 'vitest';
import { addDays, addMonths, calendarRows, isSameCalendarCell, moveInCalendar, parseDateKey } from '../src/calendar';

describe('parseDateKey', () => {
  it('reads year, month and day with any usual mark between them', () => {
    for (const text of ['2024-03-05', '2024/3/5', ' 2024.3.5 ', '20240305']) expect(parseDateKey(text)).toBe('2024-03-05');
  });

  it('refuses a day that does not exist, and anything it cannot be sure of', () => {
    for (const text of ['', '2024', '2024-3', '2023-02-29', '2024-13-01', '2024-00-10', '05/03/2024', '2024-3/5', '0000-01-01']) {
      expect(parseDateKey(text), text).toBeNull();
    }
    expect(parseDateKey('2024-02-29')).toBe('2024-02-29');
  });
});

describe('moving days', () => {
  it('goes over the ends of months and years', () => {
    expect(addDays('2024-12-31', 1)).toBe('2025-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2024-01-15', -1)).toBe('2023-12-15');
  });

  it('stays within the years with four digits, the first hundred included', () => {
    expect(addDays('0001-01-01', -1)).toBe('0001-01-01');
    expect(addDays('9999-12-31', 1)).toBe('9999-12-31');
    expect(addDays('0050-02-28', 1)).toBe('0050-03-01');
  });
});

describe('calendarRows', () => {
  it('fills six weeks from the first day of the week', () => {
    const monday = calendarRows('days', '2024-03-05', 1);
    expect(monday).toHaveLength(6);
    expect(monday[0]!.map((cell) => cell.date)).toEqual([
      '2024-02-26', '2024-02-27', '2024-02-28', '2024-02-29', '2024-03-01', '2024-03-02', '2024-03-03',
    ]);
    expect(monday[0]!.map((cell) => cell.outside)).toEqual([true, true, true, true, false, false, false]);
    expect(calendarRows('days', '2024-03-05', 0)[0]![0]!.date).toBe('2024-02-25');
  });

  it('shows the months of a year, and twelve years', () => {
    const months = calendarRows('months', '2024-03-31').flat();
    expect(months.map((cell) => cell.date.slice(0, 7))).toEqual(
      Array.from({ length: 12 }, (_, i) => `2024-${String(i + 1).padStart(2, '0')}`)
    );
    expect(months[1]!.date).toBe('2024-02-29');
    const years = calendarRows('years', '2024-03-31').flat();
    expect([years[0]!.date, years[11]!.date]).toEqual(['2016-03-31', '2027-03-31']);
  });
});

describe('moveInCalendar', () => {
  it('moves by a cell, a row and a page', () => {
    const at = '2024-03-05';
    expect(moveInCalendar('days', at, 'ArrowRight')).toBe('2024-03-06');
    expect(moveInCalendar('days', at, 'ArrowUp')).toBe('2024-02-27');
    expect(moveInCalendar('days', at, 'PageDown')).toBe('2024-04-05');
    expect(moveInCalendar('days', at, 'PageUp', { shift: true })).toBe('2023-03-05');
    expect(moveInCalendar('days', at, 'Home')).toBe('2024-03-04');
    expect(moveInCalendar('days', at, 'End', { firstDay: 0 })).toBe('2024-03-09');
    expect(moveInCalendar('months', at, 'ArrowDown')).toBe('2024-06-05');
    expect(moveInCalendar('months', at, 'PageDown')).toBe('2025-03-05');
    expect(moveInCalendar('years', at, 'ArrowLeft')).toBe('2023-03-05');
    expect(moveInCalendar('years', at, 'PageUp')).toBe('2012-03-05');
    expect(moveInCalendar('days', at, 'x')).toBeNull();
  });

  it('knows when two days share a cell', () => {
    expect(isSameCalendarCell('months', '2024-03-05', '2024-03-30')).toBe(true);
    expect(isSameCalendarCell('days', '2024-03-05', '2024-03-30')).toBe(false);
  });
});
