import { civilFromDay, monthIndex } from './dates';
import { MONTHS_PER_LEVEL, type Period } from './periods';

const monthNameCache = new Map<string, string[]>();

/** Month names for a locale, January first. */
export function monthNames(locale: string | undefined, style: 'short' | 'long'): string[] {
  const key = `${locale ?? ''}|${style}`;
  const cached = monthNameCache.get(key);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(locale, { month: style, timeZone: 'UTC' });
  const names = Array.from({ length: 12 }, (_, month) => formatter.format(new Date(Date.UTC(2021, month, 15))));
  monthNameCache.set(key, names);
  return names;
}

export interface FormatOptions {
  locale?: string;
}

/** "1 – 31 Oct 2026", "14 Sep – 6 Dec 2026", "28 Dec 2025 – 3 Jan 2026". */
export function formatDayRange(startDay: number, endDay: number, options: FormatOptions = {}): string {
  const names = monthNames(options.locale, 'short');
  const a = civilFromDay(startDay);
  const b = civilFromDay(endDay);
  const monthA = names[a.month - 1]!;
  const monthB = names[b.month - 1]!;
  if (startDay === endDay) return `${b.day} ${monthB} ${b.year}`;
  if (a.year !== b.year) return `${a.day} ${monthA} ${a.year} – ${b.day} ${monthB} ${b.year}`;
  if (a.month !== b.month) return `${a.day} ${monthA} – ${b.day} ${monthB} ${b.year}`;
  return `${a.day} – ${b.day} ${monthB} ${b.year}`;
}

export function formatDay(day: number, options: FormatOptions = {}): string {
  const { year, month, day: dayOfMonth } = civilFromDay(day);
  return `${dayOfMonth} ${monthNames(options.locale, 'short')[month - 1]!} ${year}`;
}

interface CalendarUnit {
  /** 1-based position within the year: quarter 1 to 4, half 1 to 2. */
  ordinal: number;
  year: number;
}

/** The calendar quarter, half-year or year a period lies in, or null when it straddles two. */
function calendarUnit(period: Period): CalendarUnit | null {
  if (period.level === 'custom' || period.level === 'month') return null;
  const size = MONTHS_PER_LEVEL[period.level];
  const first = civilFromDay(period.startDay);
  const last = civilFromDay(period.spanEndDay);
  const firstUnit = Math.floor(monthIndex(first.year, first.month) / size);
  const lastUnit = Math.floor(monthIndex(last.year, last.month) / size);
  if (firstUnit !== lastUnit) return null;
  // A rolling group is only named after a calendar unit when it is the whole unit.
  if (!period.clipped && period.monthCount !== size) return null;
  return { ordinal: Math.floor((first.month - 1) / size) + 1, year: first.year };
}

function monthSpan(period: Period, options: FormatOptions, withYear: boolean): string {
  const names = monthNames(options.locale, 'short');
  const first = civilFromDay(period.startDay);
  const last = civilFromDay(period.spanEndDay);
  const a = names[first.month - 1]!;
  const b = names[last.month - 1]!;
  if (first.year === last.year && first.month === last.month) return withYear ? `${a} ${first.year}` : a;
  if (!withYear) return `${a} – ${b}`;
  if (first.year === last.year) return `${a} – ${b} ${last.year}`;
  return `${a} ${first.year} – ${b} ${last.year}`;
}

/** Full name of a period: "October 2026", "Q4 2026", "H2 2026", "2026", "Sep – Nov 2025". */
export function formatPeriod(period: Period, options: FormatOptions = {}): string {
  if (period.level === 'custom') return formatDayRange(period.startDay, period.endDay, options);
  if (period.level === 'month') {
    const { year, month } = civilFromDay(period.startDay);
    return `${monthNames(options.locale, 'long')[month - 1]!} ${year}`;
  }
  const unit = calendarUnit(period);
  if (!unit) return monthSpan(period, options, true);
  if (period.level === 'quarter') return `Q${unit.ordinal} ${unit.year}`;
  if (period.level === 'half') return `H${unit.ordinal} ${unit.year}`;
  return String(unit.year);
}

/** Compact name for the timeline: "Oct", "Q4", "H2", "2026", "Sep – Nov". */
export function formatPeriodShort(period: Period, options: FormatOptions = {}): string {
  if (period.level === 'custom') return formatDayRange(period.startDay, period.endDay, options);
  if (period.level === 'month') {
    const { month } = civilFromDay(period.startDay);
    return monthNames(options.locale, 'short')[month - 1]!;
  }
  const unit = calendarUnit(period);
  if (!unit) return monthSpan(period, options, false);
  if (period.level === 'quarter') return `Q${unit.ordinal}`;
  if (period.level === 'half') return `H${unit.ordinal}`;
  return String(unit.year);
}

/** Title of a period's card: "Oct 2026", "Q4 2026", "H2 2026", "2026", "14 Sep – 2 Nov 2026". */
export function formatPeriodTitle(period: Period, options: FormatOptions = {}): string {
  if (period.level !== 'month') return formatPeriod(period, options);
  const { year, month } = civilFromDay(period.startDay);
  return `${monthNames(options.locale, 'short')[month - 1]!} ${year}`;
}

/** The year a period starts in, for the second line of its label on the timeline. Null when the label already says it. */
export function periodYear(period: Period): string | null {
  if (period.level === 'custom') return null;
  if (period.level === 'year' && calendarUnit(period)) return null;
  return String(civilFromDay(period.startDay).year);
}

const numberFormats = new Map<string, Intl.NumberFormat>();

/** A figure as the reader's locale writes it. A value that is already text is left alone. */
export function formatNumber(value: number | string, locale: string | undefined): string {
  if (typeof value === 'string') return value;
  const key = locale ?? '';
  let formatter = numberFormats.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    numberFormats.set(key, formatter);
  }
  return formatter.format(value);
}

/** Days from start to end, inclusive. */
export function dayCount(period: Period): number {
  return period.endDay - period.startDay + 1;
}
