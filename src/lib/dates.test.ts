import { describe, expect, it } from 'vitest';
import {
  addDays,
  civilFromDay,
  dayNumber,
  dayToIso,
  daysInMonth,
  fromMonthIndex,
  isoToDay,
  monthEndDay,
  monthIndex,
  monthStartDay,
  parseIso,
  todayIso,
} from './dates';

describe('day numbers', () => {
  it('counts days from 1970-01-01', () => {
    expect(dayNumber(1970, 1, 1)).toBe(0);
    expect(dayNumber(1970, 1, 2)).toBe(1);
    expect(dayNumber(1969, 12, 31)).toBe(-1);
    expect(dayNumber(2000, 3, 1)).toBe(11017);
  });

  it('round-trips every day across leap and century years', () => {
    const start = dayNumber(1899, 12, 25);
    const end = dayNumber(2101, 1, 10);
    let previous = civilFromDay(start - 1);
    for (let day = start; day <= end; day += 1) {
      const civil = civilFromDay(day);
      expect(dayNumber(civil.year, civil.month, civil.day)).toBe(day);
      const rolledOver = civil.day === 1;
      if (!rolledOver) expect(civil.day).toBe(previous.day + 1);
      else expect(previous.day).toBe(daysInMonth(previous.year, previous.month));
      previous = civil;
    }
  });

  it('knows month lengths', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2025, 2)).toBe(28);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });
});

describe('ISO dates', () => {
  it('parses real dates and rejects the rest', () => {
    expect(parseIso('2026-12-06')).toEqual({ year: 2026, month: 12, day: 6 });
    expect(parseIso('2026-02-30')).toBeNull();
    expect(parseIso('2026-13-01')).toBeNull();
    expect(parseIso('2026-1-1')).toBeNull();
    expect(parseIso('')).toBeNull();
  });

  it('converts both ways and adds days across boundaries', () => {
    expect(dayToIso(isoToDay('2024-02-29'))).toBe('2024-02-29');
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(() => isoToDay('nope')).toThrow(RangeError);
  });

  it('reads today from local calendar fields, not from UTC', () => {
    expect(todayIso(new Date(2026, 11, 6, 23, 59))).toBe('2026-12-06');
    expect(todayIso(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01');
  });
});

describe('month indexes', () => {
  it('make month arithmetic integer arithmetic', () => {
    const december = monthIndex(2025, 12);
    expect(fromMonthIndex(december + 1)).toEqual({ year: 2026, month: 1 });
    expect(fromMonthIndex(december - 12)).toEqual({ year: 2024, month: 12 });
    expect(dayToIso(monthStartDay(monthIndex(2024, 2)))).toBe('2024-02-01');
    expect(dayToIso(monthEndDay(monthIndex(2024, 2)))).toBe('2024-02-29');
    expect(dayToIso(monthEndDay(monthIndex(2025, 12)))).toBe('2025-12-31');
  });
});
