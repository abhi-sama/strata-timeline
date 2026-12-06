import { describe, expect, it } from 'vitest';
import { type HierarchyLevel, type RangePreset, anchorDay, buildPeriodTree, periodAt, periodsAt } from './periods';
import {
  MIN_UNIT_PX,
  dayToX,
  fitScale,
  handOverScale,
  hierarchyLevels,
  layoutRail,
  levelForScale,
  levelPosition,
  openingView,
  panBy,
  resolveLevel,
  revealPeriod,
  rowWeights,
  scaleForLevel,
  scaleLimits,
  unitDays,
  xToDay,
  zoomAt,
} from './zoom';

const ALL: HierarchyLevel[] = ['month', 'quarter', 'half', 'year'];

function tree(preset: RangePreset = '1y') {
  return buildPeriodTree({ kind: 'preset', preset }, { today: '2026-12-06' });
}

describe('scale to level', () => {
  it('shows a level while one of its units is at least the minimum width', () => {
    const justWide = (level: HierarchyLevel) => (MIN_UNIT_PX + 0.01) / unitDays(level);
    const justNarrow = (level: HierarchyLevel) => (MIN_UNIT_PX - 0.01) / unitDays(level);
    expect(levelForScale(justWide('month'), ALL)).toBe('month');
    expect(levelForScale(justNarrow('month'), ALL)).toBe('quarter');
    expect(levelForScale(justWide('quarter'), ALL)).toBe('quarter');
    expect(levelForScale(justNarrow('quarter'), ALL)).toBe('half');
    expect(levelForScale(justNarrow('half'), ALL)).toBe('year');
    expect(levelForScale(0.0001, ALL)).toBe('year');
    expect(levelForScale(1000, ALL)).toBe('month');
  });

  it('never leaves the levels a range has', () => {
    const levels: HierarchyLevel[] = ['month', 'quarter'];
    expect(levelForScale(0.0001, levels)).toBe('quarter');
    expect(levelForScale(1000, levels)).toBe('month');
  });

  it('steps up one level at a time as the scale falls', () => {
    const seen: HierarchyLevel[] = [];
    for (let scale = 20; scale > 0.01; scale *= 0.97) {
      const level = levelForScale(scale, ALL);
      if (seen[seen.length - 1] !== level) seen.push(level);
    }
    expect(seen).toEqual(ALL);
  });
});

describe('level position', () => {
  it('is monotonic in scale and agrees with the level shown', () => {
    let previous = -1;
    for (let scale = 30; scale > 0.005; scale *= 0.98) {
      const position = levelPosition(scale, ALL);
      expect(position).toBeGreaterThanOrEqual(previous);
      expect(position).toBeGreaterThanOrEqual(0);
      expect(position).toBeLessThanOrEqual(3);
      const shown = ALL.indexOf(levelForScale(scale, ALL));
      expect(Math.abs(position - shown)).toBeLessThanOrEqual(0.5 + 1e-9);
      previous = position;
    }
    expect(levelPosition(1000, ALL)).toBe(0);
    expect(levelPosition(0.00001, ALL)).toBe(3);
  });

  it('sits exactly halfway at each hand-over point', () => {
    expect(levelPosition(handOverScale('month'), ALL)).toBeCloseTo(0.5, 9);
    expect(levelPosition(handOverScale('quarter'), ALL)).toBeCloseTo(1.5, 9);
    expect(levelPosition(handOverScale('half'), ALL)).toBeCloseTo(2.5, 9);
  });

  it('is zero when there is nothing to step between', () => {
    expect(levelPosition(1, ['month'])).toBe(0);
    expect(levelPosition(1, [])).toBe(0);
  });
});

describe('row weights', () => {
  it('sum to one and peak on the level shown', () => {
    for (let position = 0; position <= 3; position += 0.05) {
      const weights = rowWeights(position, 4);
      expect(weights.reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1, 9);
      const peak = weights.indexOf(Math.max(...weights));
      expect(Math.abs(peak - position)).toBeLessThanOrEqual(0.5 + 1e-9);
    }
    expect(rowWeights(1, 4)).toEqual([0, 1, 0, 0]);
    expect(rowWeights(1.1, 4)).toEqual([0, 1, 0, 0]);
  });
});

describe('asking for a level by name', () => {
  it('lands inside that level for every range and viewport', () => {
    for (const preset of ['3m', '6m', '1y', '2y'] as const) {
      const periods = tree(preset);
      const levels = hierarchyLevels(periods);
      for (const width of [360, 768, 1024, 1440, 2560]) {
        const fit = fitScale(periods, width);
        const limits = scaleLimits(levels, fit, width);
        for (const level of levels) {
          const scale = scaleForLevel(level, levels, fit);
          expect(levelForScale(scale, levels)).toBe(level);
          expect(scale).toBeGreaterThanOrEqual(limits.min - 1e-12);
          expect(scale).toBeLessThanOrEqual(limits.max + 1e-12);
          expect(Math.abs(levelPosition(scale, levels) - levels.indexOf(level))).toBeLessThan(0.5);
        }
      }
    }
  });

  it('uses the fit when the whole range fits at that level', () => {
    const periods = tree('1y');
    const levels = hierarchyLevels(periods);
    const fit = fitScale(periods, 1440);
    expect(levelForScale(fit, levels)).toBe('month');
    expect(scaleForLevel('month', levels, fit)).toBe(fit);
    expect(scaleForLevel('quarter', levels, fit)).toBeLessThan(fit);
  });

  it('reaches the coarsest level by zooming out past the fit', () => {
    const periods = tree('1y');
    const levels = hierarchyLevels(periods);
    const fit = fitScale(periods, 1440);
    const limits = scaleLimits(levels, fit, 1440);
    expect(limits.min).toBeLessThan(fit);
    expect(levelForScale(limits.min, levels)).toBe('year');
    expect(levelPosition(limits.min, levels)).toBeCloseTo(3, 9);
    expect(levelForScale(limits.max, levels)).toBe('month');
  });
});

describe('rail layout', () => {
  const width = 1000;

  it('never draws the range smaller than the viewport', () => {
    const periods = tree('1y');
    const fit = fitScale(periods, width);
    const layout = layoutRail({ scale: fit / 8, center: periods.startDay }, periods, width);
    expect(layout.scale).toBe(fit);
    expect(layout.scrollX).toBe(0);
    expect(layout.contentWidth).toBeCloseTo(width, 6);
  });

  it('converts between days and pixels both ways', () => {
    const periods = tree('2y');
    const view = { scale: 4, center: periods.startDay + 300 };
    const layout = layoutRail(view, periods, width);
    for (const day of [periods.startDay, periods.startDay + 123.5, periods.endDay]) {
      expect(xToDay(dayToX(day, periods, layout), periods, layout)).toBeCloseTo(day, 9);
    }
    expect(dayToX(view.center, periods, layout)).toBeCloseTo(width / 2, 6);
  });

  it('keeps the day under the pointer still while zooming', () => {
    const periods = tree('2y');
    const levels = hierarchyLevels(periods);
    const view = { scale: 3, center: periods.startDay + 365 };
    const anchorX = 640;
    const before = xToDay(anchorX, periods, layoutRail(view, periods, width));
    const zoomed = zoomAt(view, 5, anchorX, periods, width, levels);
    const after = xToDay(anchorX, periods, layoutRail(zoomed, periods, width));
    expect(after).toBeCloseTo(before, 6);
    expect(zoomed.scale).toBe(5);
  });

  it('clamps zoom to its limits', () => {
    const periods = tree('1y');
    const levels = hierarchyLevels(periods);
    const limits = scaleLimits(levels, fitScale(periods, width), width);
    const view = openingView(periods, levels, 'month', width);
    expect(zoomAt(view, 1e9, 500, periods, width, levels).scale).toBe(limits.max);
    expect(zoomAt(view, 1e-9, 500, periods, width, levels).scale).toBe(limits.min);
  });

  it('pans by pixels and stops at both ends without storing hidden travel', () => {
    const periods = tree('2y');
    const start = { scale: 4, center: periods.startDay + 365 };
    const moved = panBy(start, -200, periods, width);
    expect(moved.center - start.center).toBeCloseTo(50, 6);

    const pinned = panBy(start, 1e7, periods, width);
    expect(layoutRail(pinned, periods, width).scrollX).toBe(0);
    const back = panBy(pinned, -100, periods, width);
    expect(layoutRail(back, periods, width).scrollX).toBeCloseTo(100, 6);

    const end = panBy(start, -1e7, periods, width);
    const endLayout = layoutRail(end, periods, width);
    expect(endLayout.scrollX).toBeCloseTo(endLayout.contentWidth - width, 6);
  });

  it('opens at the preferred level on the most recent period', () => {
    const periods = tree('2y');
    const levels = hierarchyLevels(periods);
    const view = openingView(periods, levels, 'month', width);
    expect(levelForScale(view.scale, levels)).toBe('month');
    const layout = layoutRail(view, periods, width);
    expect(layout.scrollX).toBeCloseTo(layout.contentWidth - width, 6);

    const short = tree('3m');
    const fallback = openingView(short, hierarchyLevels(short), 'year', width);
    expect(levelForScale(fallback.scale, hierarchyLevels(short))).toBe('quarter');
  });

  it('reveals a period that is off screen and leaves a visible one alone', () => {
    const periods = tree('2y');
    const levels = hierarchyLevels(periods);
    const view = openingView(periods, levels, 'month', width);
    const months = periodsAt(periods, 'month');
    expect(revealPeriod(view, months[23]!, periods, width)).toBe(view);

    const revealed = revealPeriod(view, months[0]!, periods, width);
    const layout = layoutRail(revealed, periods, width);
    expect(dayToX(months[0]!.startDay, periods, layout)).toBeGreaterThanOrEqual(0);
    expect(dayToX(months[0]!.spanEndDay + 1, periods, layout)).toBeLessThanOrEqual(width);
  });
});

describe('a pinned level', () => {
  it('holds across the whole zoom range, and Auto follows the scale', () => {
    const periods = tree('2y');
    const levels = hierarchyLevels(periods);
    const width = 1024;
    const limits = scaleLimits(levels, fitScale(periods, width), width);
    for (let scale = limits.max; scale >= limits.min; scale *= 0.9) {
      for (const level of levels) expect(resolveLevel(scale, levels, level)).toBe(level);
      expect(resolveLevel(scale, levels, null)).toBe(levelForScale(scale, levels));
    }
  });

  it('falls back to the coarsest level when the range does not have the pinned one', () => {
    expect(resolveLevel(5, ['month', 'quarter'], 'year')).toBe('quarter');
  });

  it('never zooms out past the fit, so zoom only scales the rail', () => {
    const periods = tree('1y');
    const levels = hierarchyLevels(periods);
    const width = 1440;
    const fit = fitScale(periods, width);
    const view = openingView(periods, levels, 'month', width);
    const out = zoomAt(view, 1e-9, 700, periods, width, levels, true);
    expect(out.scale).toBe(fit);
    expect(layoutRail(out, periods, width).scale).toBe(fit);
    const auto = zoomAt(view, 1e-9, 700, periods, width, levels);
    expect(auto.scale).toBeLessThan(fit);
    const closer = zoomAt(view, fit * 3, 700, periods, width, levels, true);
    expect(closer.scale).toBeCloseTo(fit * 3, 9);
  });
});

describe('zooming keeps the reader in place', () => {
  it('walks month → quarter → half → year and back to the same month', () => {
    const periods = tree('1y');
    const levels = hierarchyLevels(periods);
    const width = 1440;
    const october = periodsAt(periods, 'month')[9]!;
    const focus = anchorDay(october);
    let view = openingView(periods, levels, 'month', width);
    const path: string[] = [];
    const record = () => {
      const level = levelForScale(view.scale, levels);
      const id = periodAt(periods, level, focus)!.id;
      if (path[path.length - 1] !== id) path.push(id);
    };
    record();
    for (let step = 0; step < 80; step += 1) {
      view = zoomAt(view, view.scale * 0.93, 700, periods, width, levels);
      record();
    }
    for (let step = 0; step < 80; step += 1) {
      view = zoomAt(view, view.scale / 0.93, 700, periods, width, levels);
      record();
    }
    const quarter = periodsAt(periods, 'quarter')[3]!.id;
    const half = periodsAt(periods, 'half')[1]!.id;
    const year = periodsAt(periods, 'year')[0]!.id;
    expect(path).toEqual([october.id, quarter, half, year, half, quarter, october.id]);
  });
});
