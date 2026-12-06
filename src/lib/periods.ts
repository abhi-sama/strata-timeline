import {
  type IsoDate,
  civilFromDay,
  clamp,
  dayToIso,
  isoToDay,
  monthEndDay,
  monthIndex,
  monthStartDay,
} from './dates';

/** Levels that form the hierarchy, finest first. */
export const HIERARCHY_LEVELS = ['month', 'quarter', 'half', 'year'] as const;
export type HierarchyLevel = (typeof HIERARCHY_LEVELS)[number];
export type PeriodLevel = HierarchyLevel | 'custom';

export const MONTHS_PER_LEVEL: Record<HierarchyLevel, number> = { month: 1, quarter: 3, half: 6, year: 12 };

export const RANGE_PRESETS = ['3m', '6m', '1y', '2y'] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];

export const PRESET_MONTHS: Record<RangePreset, number> = { '3m': 3, '6m': 6, '1y': 12, '2y': 24 };

export type RangeValue =
  | { kind: 'preset'; preset: RangePreset }
  | { kind: 'custom'; start: IsoDate; end: IsoDate };

/**
 * `calendar` (the default) groups months by calendar quarter, half-year and
 * year, and marks groups the range cuts short. `rolling` groups them in
 * threes, sixes and twelves counted from the start of the range, so the
 * hierarchy is always balanced whatever the current month.
 */
export type Alignment = 'rolling' | 'calendar';

export interface BuildOptions {
  /** The reader's current date. Nothing after it has data. */
  today: IsoDate;
  alignment?: Alignment;
  /** Whether a preset range ends with the month in progress. Default true. */
  includeCurrentMonth?: boolean;
}

export interface Period {
  /** Stable identifier derived from level and dates. */
  id: string;
  level: PeriodLevel;
  /** First day with data, inclusive. */
  start: IsoDate;
  /** Last day with data, inclusive. For a period in progress this is today. */
  end: IsoDate;
  startDay: number;
  endDay: number;
  /** Last calendar day the period will cover once it is complete, inclusive. */
  spanEndDay: number;
  /** Whole or part months covered. */
  monthCount: number;
  /** The period is still in progress: it runs through today, not to its calendar end. */
  partial: boolean;
  /** Calendar alignment only: the range cuts this group short, so it covers only part of its calendar unit. */
  clipped: boolean;
  parentId: string | null;
  childIds: string[];
}

export interface PeriodTree {
  range: RangeValue;
  /** Levels present in this tree, finest first. `['custom']` for a custom range. */
  levels: PeriodLevel[];
  byLevel: Partial<Record<PeriodLevel, Period[]>>;
  byId: Map<string, Period>;
  /** First day on the time axis. */
  startDay: number;
  /** Last day on the time axis, inclusive (the calendar end of the last period). */
  endDay: number;
}

export function periodId(level: PeriodLevel, start: IsoDate, end: IsoDate): string {
  return `${level}:${start}:${end}`;
}

function makePeriod(level: PeriodLevel, startDay: number, endDay: number, spanEndDay: number, monthCount: number): Period {
  const start = dayToIso(startDay);
  const end = dayToIso(endDay);
  return {
    id: periodId(level, start, end),
    level,
    start,
    end,
    startDay,
    endDay,
    spanEndDay,
    monthCount,
    partial: endDay < spanEndDay,
    clipped: false,
    parentId: null,
    childIds: [],
  };
}

function monthIndexOfDay(day: number): number {
  const { year, month } = civilFromDay(day);
  return monthIndex(year, month);
}

/** Hierarchy levels a range of `monthCount` months can hold, finest first. */
export function levelsForMonthCount(monthCount: number): HierarchyLevel[] {
  return HIERARCHY_LEVELS.filter((level) => MONTHS_PER_LEVEL[level] <= monthCount);
}

function buildPresetTree(range: RangeValue & { kind: 'preset' }, options: BuildOptions): PeriodTree {
  const todayDay = isoToDay(options.today);
  const alignment = options.alignment ?? 'calendar';
  const includeCurrent = options.includeCurrentMonth ?? true;
  const count = PRESET_MONTHS[range.preset];

  const lastMonth = monthIndexOfDay(todayDay) - (includeCurrent ? 0 : 1);
  const firstMonth = lastMonth - count + 1;

  const months: Period[] = [];
  for (let index = firstMonth; index <= lastMonth; index += 1) {
    const startDay = monthStartDay(index);
    const spanEndDay = monthEndDay(index);
    months.push(makePeriod('month', startDay, Math.min(spanEndDay, todayDay), spanEndDay, 1));
  }

  const levels = levelsForMonthCount(count);
  const byLevel: Partial<Record<PeriodLevel, Period[]>> = { month: months };
  const byId = new Map<string, Period>(months.map((month) => [month.id, month]));

  let previous = months;
  let previousSize = 1;
  for (const level of levels.slice(1)) {
    const size = MONTHS_PER_LEVEL[level];
    const groups = new Map<number, Period[]>();
    previous.forEach((child, position) => {
      const key =
        alignment === 'calendar'
          ? Math.floor(monthIndexOfDay(child.startDay) / size)
          : Math.floor((position * previousSize) / size);
      const group = groups.get(key);
      if (group) group.push(child);
      else groups.set(key, [child]);
    });

    const parents: Period[] = [];
    for (const children of groups.values()) {
      const first = children[0]!;
      const last = children[children.length - 1]!;
      const monthCount = children.reduce((sum, child) => sum + child.monthCount, 0);
      const parent = makePeriod(level, first.startDay, last.endDay, last.spanEndDay, monthCount);
      parent.partial = children.some((child) => child.partial);
      parent.clipped = monthCount < size;
      parent.childIds = children.map((child) => child.id);
      for (const child of children) child.parentId = parent.id;
      parents.push(parent);
      byId.set(parent.id, parent);
    }
    byLevel[level] = parents;
    previous = parents;
    previousSize = size;
  }

  return {
    range,
    levels,
    byLevel,
    byId,
    startDay: months[0]!.startDay,
    endDay: months[months.length - 1]!.spanEndDay,
  };
}

function buildCustomTree(range: RangeValue & { kind: 'custom' }, options: BuildOptions): PeriodTree {
  const todayDay = isoToDay(options.today);
  const a = isoToDay(range.start);
  const b = isoToDay(range.end);
  const startDay = Math.min(a, b, todayDay);
  const endDay = clamp(Math.max(a, b), startDay, todayDay);
  const monthCount = monthIndexOfDay(endDay) - monthIndexOfDay(startDay) + 1;
  const period = makePeriod('custom', startDay, endDay, endDay, monthCount);
  period.partial = endDay === todayDay;
  return {
    range,
    levels: ['custom'],
    byLevel: { custom: [period] },
    byId: new Map([[period.id, period]]),
    startDay,
    endDay,
  };
}

/** Resolves a range into its periods and the hierarchy that joins them. */
export function buildPeriodTree(range: RangeValue, options: BuildOptions): PeriodTree {
  return range.kind === 'preset' ? buildPresetTree(range, options) : buildCustomTree(range, options);
}

export function periodsAt(tree: PeriodTree, level: PeriodLevel): Period[] {
  return tree.byLevel[level] ?? [];
}

/** The period at `level` that contains `day`, or the nearest one when the day is outside the range. */
export function periodAt(tree: PeriodTree, level: PeriodLevel, day: number): Period | null {
  const periods = periodsAt(tree, level);
  if (periods.length === 0) return null;
  for (const period of periods) {
    if (day <= period.spanEndDay) return period;
  }
  return periods[periods.length - 1]!;
}

/** Ancestors from the immediate parent up to the top. */
export function ancestorsOf(tree: PeriodTree, id: string): Period[] {
  const result: Period[] = [];
  let current = tree.byId.get(id);
  while (current?.parentId) {
    const parent = tree.byId.get(current.parentId);
    if (!parent) break;
    result.push(parent);
    current = parent;
  }
  return result;
}

export function childrenOf(tree: PeriodTree, id: string): Period[] {
  const period = tree.byId.get(id);
  if (!period) return [];
  return period.childIds.flatMap((childId) => tree.byId.get(childId) ?? []);
}

/** Every period below `id`, at every level. */
export function descendantsOf(tree: PeriodTree, id: string): Period[] {
  const result: Period[] = [];
  const queue = childrenOf(tree, id);
  while (queue.length > 0) {
    const next = queue.shift()!;
    result.push(next);
    queue.push(...childrenOf(tree, next.id));
  }
  return result;
}

/** The periods before and after `id` at its own level. */
export function neighboursOf(tree: PeriodTree, id: string): { previous: Period | null; next: Period | null } {
  const period = tree.byId.get(id);
  if (!period) return { previous: null, next: null };
  const siblings = periodsAt(tree, period.level);
  const position = siblings.findIndex((sibling) => sibling.id === id);
  return { previous: siblings[position - 1] ?? null, next: siblings[position + 1] ?? null };
}

/**
 * The day that stands for a period when the reader's place in time is recorded.
 * The midpoint keeps a round trip stable: a month's day falls inside its
 * quarter, half-year and year, so stepping up and back down returns to it.
 */
export function anchorDay(period: Period): number {
  return Math.floor((period.startDay + period.spanEndDay) / 2);
}

/** Periods ordered so that every period comes after the periods it is built from. */
export function inBuildOrder(tree: PeriodTree): Period[] {
  return tree.levels.flatMap((level) => periodsAt(tree, level));
}

export function sameRange(a: RangeValue, b: RangeValue): boolean {
  if (a.kind === 'preset' && b.kind === 'preset') return a.preset === b.preset;
  if (a.kind === 'custom' && b.kind === 'custom') return a.start === b.start && a.end === b.end;
  return false;
}
