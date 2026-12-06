import { describe, expect, it } from 'vitest';
import { dayToIso } from './dates';
import { formatDayRange, formatPeriod, formatPeriodShort, formatPeriodTitle, periodYear } from './format';
import {
  type RangePreset,
  ancestorsOf,
  anchorDay,
  buildPeriodTree,
  childrenOf,
  descendantsOf,
  inBuildOrder,
  neighboursOf,
  periodAt,
  periodsAt,
} from './periods';

const TODAY = '2026-12-06';

type Extra = Partial<Parameters<typeof buildPeriodTree>[1]>;

function preset(name: RangePreset, today = TODAY, extra: Extra = {}) {
  return buildPeriodTree({ kind: 'preset', preset: name }, { today, ...extra });
}

function rolling(name: RangePreset, today = TODAY, extra: Extra = {}) {
  return preset(name, today, { alignment: 'rolling', ...extra });
}

function counts(tree: ReturnType<typeof preset>) {
  return tree.levels.map((level) => periodsAt(tree, level).length);
}

describe('rolling groups: a balanced hierarchy', () => {
  it('rolls one year up as 12 → 4 → 2 → 1', () => {
    const tree = rolling('1y');
    expect(tree.levels).toEqual(['month', 'quarter', 'half', 'year']);
    expect(counts(tree)).toEqual([12, 4, 2, 1]);
  });

  it('keeps the same shape for the other presets', () => {
    expect(counts(rolling('3m'))).toEqual([3, 1]);
    expect(rolling('3m').levels).toEqual(['month', 'quarter']);
    expect(counts(rolling('6m'))).toEqual([6, 2, 1]);
    expect(rolling('6m').levels).toEqual(['month', 'quarter', 'half']);
    expect(counts(rolling('2y'))).toEqual([24, 8, 4, 2]);
  });

  it('stays balanced whatever the current month is', () => {
    for (const today of ['2026-01-15', '2026-02-28', '2026-08-14', '2024-02-29', '2025-11-30']) {
      for (const name of ['3m', '6m', '1y', '2y'] as const) {
        const tree = rolling(name, today);
        for (const level of tree.levels.slice(1)) {
          for (const period of periodsAt(tree, level)) {
            const children = childrenOf(tree, period.id);
            expect(children.length).toBe(level === 'quarter' ? 3 : 2);
            expect(children[0]!.startDay).toBe(period.startDay);
            expect(children[children.length - 1]!.spanEndDay).toBe(period.spanEndDay);
            expect(period.clipped).toBe(false);
          }
        }
      }
    }
  });

  it('covers the time axis with no gaps or overlaps at every level, in both alignments', () => {
    for (const tree of [rolling('2y', '2026-08-14'), preset('2y', '2026-08-14')])
    for (const level of tree.levels) {
      const periods = periodsAt(tree, level);
      expect(periods[0]!.startDay).toBe(tree.startDay);
      expect(periods[periods.length - 1]!.spanEndDay).toBe(tree.endDay);
      for (let index = 1; index < periods.length; index += 1) {
        expect(periods[index]!.startDay).toBe(periods[index - 1]!.spanEndDay + 1);
      }
    }
  });

  it('links every period to its parent and children', () => {
    const tree = rolling('1y');
    for (const period of tree.byId.values()) {
      for (const child of childrenOf(tree, period.id)) expect(child.parentId).toBe(period.id);
      if (period.level !== 'year') expect(tree.byId.get(period.parentId!)).toBeDefined();
      else expect(period.parentId).toBeNull();
    }
    const october = periodsAt(tree, 'month')[9]!;
    expect(ancestorsOf(tree, october.id).map((p) => p.level)).toEqual(['quarter', 'half', 'year']);
    const year = periodsAt(tree, 'year')[0]!;
    expect(descendantsOf(tree, year.id)).toHaveLength(12 + 4 + 2);
  });

  it('orders periods so each comes after the periods it is built from', () => {
    const tree = preset('1y');
    const seen = new Set<string>();
    for (const period of inBuildOrder(tree)) {
      for (const childId of period.childIds) expect(seen.has(childId)).toBe(true);
      seen.add(period.id);
    }
    expect(seen.size).toBe(tree.byId.size);
  });
});

describe('the month in progress', () => {
  it('ends today and makes every ancestor partial', () => {
    const tree = preset('1y');
    const months = periodsAt(tree, 'month');
    const december = months[11]!;
    expect(december.start).toBe('2026-12-01');
    expect(december.end).toBe(TODAY);
    expect(december.partial).toBe(true);
    expect(months.slice(0, 11).every((month) => !month.partial)).toBe(true);
    expect(ancestorsOf(tree, december.id).every((period) => period.partial)).toBe(true);
    expect(periodsAt(tree, 'quarter')[0]!.partial).toBe(false);
    expect(tree.endDay).toBe(december.spanEndDay);
    expect(december.spanEndDay).toBeGreaterThan(december.endDay);
  });

  it('is complete on the last day of the month', () => {
    const tree = preset('3m', '2026-11-30');
    expect(periodsAt(tree, 'month').some((month) => month.partial)).toBe(false);
  });

  it('can be left out, ending the range at the last complete month', () => {
    const tree = preset('1y', TODAY, { includeCurrentMonth: false });
    const months = periodsAt(tree, 'month');
    expect(months[0]!.start).toBe('2025-12-01');
    expect(months[11]!.end).toBe('2026-11-30');
    expect([...tree.byId.values()].some((period) => period.partial)).toBe(false);
  });

  it('crosses year boundaries and leap days', () => {
    const tree = preset('3m', '2024-03-10');
    const months = periodsAt(tree, 'month');
    expect(months.map((month) => month.start)).toEqual(['2024-01-01', '2024-02-01', '2024-03-01']);
    expect(months[1]!.end).toBe('2024-02-29');
    const wrapped = preset('6m', '2026-02-10');
    expect(periodsAt(wrapped, 'month')[0]!.start).toBe('2025-09-01');
  });
});

describe('identifiers', () => {
  it('are stable and shared between ranges that contain the same period', () => {
    const year = preset('1y');
    const twoYears = preset('2y');
    const october = periodsAt(year, 'month')[9]!;
    expect(october.id).toBe('month:2026-10-01:2026-10-31');
    expect(twoYears.byId.has(october.id)).toBe(true);
    expect(new Set([...year.byId.keys()]).size).toBe(19);
  });
});

describe('calendar alignment, the default', () => {
  it('is what a preset uses when nothing else is asked for', () => {
    const tree = preset('1y', '2026-08-14');
    expect(periodsAt(tree, 'quarter').map((quarter) => formatPeriod(quarter))[0]).toBe('Q3 2025');
  });

  it('makes a calendar year 12 → 4 → 2 → 1 with Q1 as January to March', () => {
    const tree = preset('1y');
    expect(counts(tree)).toEqual([12, 4, 2, 1]);
    const [q1] = periodsAt(tree, 'quarter');
    expect([q1!.start, dayToIso(q1!.spanEndDay)]).toEqual(['2026-01-01', '2026-03-31']);
    const [h1] = periodsAt(tree, 'half');
    expect([h1!.start, dayToIso(h1!.spanEndDay)]).toEqual(['2026-01-01', '2026-06-30']);
    expect([...tree.byId.values()].some((period) => period.clipped)).toBe(false);
  });

  it('groups by calendar quarter, half-year and year and marks cut groups', () => {
    const tree = preset('1y', '2026-08-14');
    const quarters = periodsAt(tree, 'quarter');
    expect(quarters.map((quarter) => formatPeriod(quarter))).toEqual([
      'Q3 2025',
      'Q4 2025',
      'Q1 2026',
      'Q2 2026',
      'Q3 2026',
    ]);
    expect(quarters.map((quarter) => quarter.clipped)).toEqual([true, false, false, false, true]);
    expect(quarters[0]!.monthCount).toBe(1);
    expect(periodsAt(tree, 'year').map((year) => formatPeriod(year))).toEqual(['2025', '2026']);
  });

  it('matches rolling groups when the range is a calendar year', () => {
    expect([...preset('1y').byId.keys()]).toEqual([...rolling('1y').byId.keys()]);
  });
});

describe('custom ranges', () => {
  it('produce a single period for exactly the chosen dates', () => {
    const tree = buildPeriodTree({ kind: 'custom', start: '2026-09-14', end: '2026-11-02' }, { today: TODAY });
    expect(tree.levels).toEqual(['custom']);
    const [period] = periodsAt(tree, 'custom');
    expect(period!.id).toBe('custom:2026-09-14:2026-11-02');
    expect(period!.partial).toBe(false);
    expect(period!.monthCount).toBe(3);
  });

  it('never run past today and accept dates in either order', () => {
    const tree = buildPeriodTree({ kind: 'custom', start: '2027-01-10', end: '2026-11-20' }, { today: TODAY });
    const [period] = periodsAt(tree, 'custom');
    expect(period!.start).toBe('2026-11-20');
    expect(period!.end).toBe(TODAY);
    expect(period!.partial).toBe(true);
  });
});

describe('keeping place in time', () => {
  it('returns to the same month after stepping up through every level and back, in both alignments', () => {
    for (const tree of [rolling('2y', '2026-08-14'), preset('2y', '2026-08-14')])
    for (const month of periodsAt(tree, 'month')) {
      const day = anchorDay(month);
      const up = (['quarter', 'half', 'year'] as const).map((level) => periodAt(tree, level, day)!);
      expect(up.map((period) => period.id)).toEqual(ancestorsOf(tree, month.id).map((period) => period.id));
      expect(periodAt(tree, 'month', day)!.id).toBe(month.id);
    }
  });

  it('clamps days outside the range to the nearest period', () => {
    const tree = preset('1y');
    expect(periodAt(tree, 'month', tree.startDay - 400)!.id).toBe(periodsAt(tree, 'month')[0]!.id);
    expect(periodAt(tree, 'month', tree.endDay + 400)!.id).toBe(periodsAt(tree, 'month')[11]!.id);
  });

  it('finds neighbours at the same level', () => {
    const tree = preset('1y');
    const quarters = periodsAt(tree, 'quarter');
    expect(neighboursOf(tree, quarters[0]!.id)).toEqual({ previous: null, next: quarters[1] });
    expect(neighboursOf(tree, quarters[3]!.id)).toEqual({ previous: quarters[2], next: null });
  });
});

describe('labels', () => {
  it('name calendar units and fall back to month spans for rolling groups', () => {
    const calendarYear = preset('1y');
    expect(formatPeriod(periodsAt(calendarYear, 'month')[9]!)).toBe('October 2026');
    expect(formatPeriod(periodsAt(calendarYear, 'quarter')[3]!)).toBe('Q4 2026');
    expect(formatPeriod(periodsAt(calendarYear, 'half')[1]!)).toBe('H2 2026');
    expect(formatPeriod(periodsAt(calendarYear, 'year')[0]!)).toBe('2026');
    expect(formatPeriodShort(periodsAt(calendarYear, 'quarter')[3]!)).toBe('Q4');

    const groups = rolling('1y', '2026-08-14');
    expect(formatPeriod(periodsAt(groups, 'quarter')[0]!)).toBe('Sep – Nov 2025');
    expect(formatPeriod(periodsAt(groups, 'quarter')[1]!)).toBe('Dec 2025 – Feb 2026');
    expect(formatPeriodShort(periodsAt(groups, 'quarter')[1]!)).toBe('Dec – Feb');
    expect(formatPeriod(periodsAt(groups, 'year')[0]!)).toBe('Sep 2025 – Aug 2026');
  });

  it('format day ranges compactly', () => {
    const tree = buildPeriodTree({ kind: 'custom', start: '2026-09-14', end: '2026-12-06' }, { today: TODAY });
    const [period] = periodsAt(tree, 'custom');
    expect(formatPeriod(period!)).toBe('14 Sep – 6 Dec 2026');
    expect(formatDayRange(period!.startDay, period!.startDay + 3)).toBe('14 – 17 Sep 2026');
    expect(formatDayRange(period!.startDay - 300, period!.startDay)).toBe('18 Nov 2025 – 14 Sep 2026');
  });

  it('title a card with its year and give the timeline the year on its own', () => {
    const tree = rolling('1y', '2026-08-14');
    const months = periodsAt(tree, 'month');
    expect(formatPeriodTitle(months[0]!)).toBe('Sep 2025');
    expect(formatPeriodTitle(months[4]!)).toBe('Jan 2026');
    expect(formatPeriodTitle(periodsAt(tree, 'quarter')[0]!)).toBe(formatPeriod(periodsAt(tree, 'quarter')[0]!));
    expect(periodYear(months[0]!)).toBe('2025');
    expect(periodYear(months[4]!)).toBe('2026');
    expect(periodYear(periodsAt(tree, 'quarter')[0]!)).toBe('2025');
    const calendarYear = buildPeriodTree({ kind: 'preset', preset: '2y' }, { today: '2026-12-31' });
    expect(periodYear(periodsAt(calendarYear, 'year')[0]!)).toBeNull();
  });
});
