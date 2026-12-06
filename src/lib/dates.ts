/**
 * Calendar dates without clocks or time zones.
 *
 * A date is an ISO string (`YYYY-MM-DD`). Arithmetic happens on day numbers
 * (whole days since 1970-01-01 in the proleptic Gregorian calendar), computed
 * with integer maths so no `Date` parsing or time zone is ever involved.
 */

export type IsoDate = string;

export interface CivilDate {
  year: number;
  /** 1 to 12 */
  month: number;
  /** 1 to 31 */
  day: number;
}

const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Day number of a civil date (days since 1970-01-01). */
export function dayNumber(year: number, month: number, day: number): number {
  // Shift the year so it starts in March; leap days then fall at the end.
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/** Civil date of a day number. */
export function civilFromDay(dayNum: number): CivilDate {
  const z = dayNum + 719468;
  const era = Math.floor(z / 146097);
  const dayOfEra = z - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
  );
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const mp = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

export function toIso(year: number, month: number, day: number): IsoDate {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Parses `YYYY-MM-DD`, returning null for anything that is not a real date. */
export function parseIso(value: string): CivilDate | null {
  const match = ISO_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function isIsoDate(value: unknown): value is IsoDate {
  return typeof value === 'string' && parseIso(value) !== null;
}

export function isoToDay(value: IsoDate): number {
  const civil = parseIso(value);
  if (!civil) throw new RangeError(`Not a calendar date: ${value}`);
  return dayNumber(civil.year, civil.month, civil.day);
}

export function dayToIso(dayNum: number): IsoDate {
  const { year, month, day } = civilFromDay(dayNum);
  return toIso(year, month, day);
}

export function addDays(value: IsoDate, days: number): IsoDate {
  return dayToIso(isoToDay(value) + days);
}

/** Months since year 0, so month arithmetic is plain integer arithmetic. */
export function monthIndex(year: number, month: number): number {
  return year * 12 + (month - 1);
}

export function fromMonthIndex(index: number): { year: number; month: number } {
  const year = Math.floor(index / 12);
  return { year, month: index - year * 12 + 1 };
}

export function monthStartDay(index: number): number {
  const { year, month } = fromMonthIndex(index);
  return dayNumber(year, month, 1);
}

/** Last day of the month, inclusive. */
export function monthEndDay(index: number): number {
  return monthStartDay(index + 1) - 1;
}

/** The reader's local calendar date. */
export function todayIso(now: Date = new Date()): IsoDate {
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
