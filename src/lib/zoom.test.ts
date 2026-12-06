import { describe, expect, it } from 'vitest';
import { type HierarchyLevel, MONTHS_PER_LEVEL, type RangePreset, buildPeriodTree, periodAt, periodsAt } from './periods';
import {
  CARD_GAP,
  type CardView,
  MIN_CARD_SLOT,
  type ZoomStop,
  cardX,
  countLimits,
  dayOfIndex,
  drawnZoom,
  hierarchyLevels,
  indexOfDay,
  keepDayInView,
  layoutLevel,
  layoutRow,
  nearestStop,
  openingView,
  panRow,
  positionOf,
  relatedPeriod,
  resolveView,
  revealIndex,
  revealPeriod,
  rowPadding,
  settleView,
  showsDay,
  stopOfLevel,
  viewAtPosition,
  viewOnStop,
  visibleRange,
  zoomRow,
  zoomStops,
} from './zoom';

const ALL: HierarchyLevel[] = ['month', 'quarter', 'half', 'year'];
const TODAY = '2026-12-06';
const WIDE = 1440;

function tree(preset: RangePreset = '1y') {
  return buildPeriodTree({ kind: 'preset', preset }, { today: TODAY });
}

const name = (stop: ZoomStop) => `${stop.level}:${stop.count}`;

describe('row geometry', () => {
  it('keeps a margin that grows with the row, within limits', () => {
    expect(rowPadding(320)).toBe(24);
    expect(rowPadding(1200)).toBe(26);
    expect(rowPadding(1440)).toBe(32);
    expect(rowPadding(2560)).toBe(32);
  });

  it('shows at least two cards on a wide row and as many as stay readable', () => {
    expect(countLimits(12, WIDE)).toEqual({ min: 2, max: 5 });
    expect(countLimits(12, 1920)).toEqual({ min: 2, max: 7 });
    expect(countLimits(12, 768)).toEqual({ min: 2, max: 3 });
    expect(countLimits(12, 420)).toEqual({ min: 1, max: 1 });
    // Never more cards than there are periods.
    expect(countLimits(1, WIDE)).toEqual({ min: 1, max: 1 });
    expect(countLimits(3, 1920)).toEqual({ min: 2, max: 3 });
  });

  it('fills the row exactly with the cards it shows', () => {
    const range = tree();
    const layout = layoutLevel('month', 4, range.startDay, range, WIDE);
    expect(layout.slot * layout.count - CARD_GAP).toBeCloseTo(WIDE - layout.pad * 2, 6);
    expect(layout.cardWidth).toBeCloseTo(layout.slot - CARD_GAP, 9);
    expect(cardX(layout, 0)).toBe(layout.pad);
    expect(cardX(layout, 3) + layout.cardWidth).toBeCloseTo(WIDE - layout.pad, 6);
  });

  it('never leaves a gap at either end of the row', () => {
    const range = tree();
    expect(layoutLevel('month', 4, range.startDay - 400, range, WIDE).first).toBe(0);
    expect(layoutLevel('month', 4, range.endDay + 400, range, WIDE).first).toBe(8);
    // Asked for more cards than there are, it shows them all.
    expect(layoutLevel('quarter', 9, range.startDay, range, WIDE).count).toBe(periodsAt(range, 'quarter').length);
  });

  it('turns a day into a place among the periods and back', () => {
    const range = tree();
    for (const level of ALL) {
      const periods = periodsAt(range, level);
      periods.forEach((period, index) => {
        expect(indexOfDay(range, level, period.startDay)).toBeCloseTo(index, 9);
        expect(dayOfIndex(range, level, index)).toBe(period.startDay);
      });
      const day = range.startDay + 100.25;
      expect(dayOfIndex(range, level, indexOfDay(range, level, day))).toBeCloseTo(day, 6);
    }
  });

  it('draws only the cards on screen and one either side', () => {
    expect(visibleRange({ first: 0, count: 4, total: 12 })).toEqual({ from: 0, to: 4 });
    expect(visibleRange({ first: 3.4, count: 4, total: 12 })).toEqual({ from: 2, to: 8 });
    expect(visibleRange({ first: 8, count: 4, total: 12 })).toEqual({ from: 7, to: 11 });
  });
});

describe('zoom stops', () => {
  it('fit more cards of a level, then hand over to the level above', () => {
    const range = tree();
    expect(zoomStops(range, ALL, WIDE).map(name)).toEqual([
      'month:2',
      'month:3',
      'month:4',
      'month:5',
      'quarter:2',
      'quarter:3',
      'quarter:4',
      'half:2',
      'year:1',
    ]);
  });

  it('never show less time on the way out, and give every level a stop', () => {
    for (const preset of ['3m', '6m', '1y', '2y'] as const) {
      const range = tree(preset);
      const levels = hierarchyLevels(range);
      for (const width of [420, 768, 1024, 1440, 1920, 2560]) {
        const stops = zoomStops(range, levels, width);
        const where = `${preset} at ${width}`;
        expect(new Set(stops.map((stop) => stop.level)), where).toEqual(new Set(levels));
        // Levels come in order, finest first.
        const order = stops.map((stop) => levels.indexOf(stop.level));
        expect([...order].sort((a, b) => a - b), where).toEqual(order);
        for (let index = 1; index < stops.length; index += 1) {
          const before = stops[index - 1]!;
          const stop = stops[index]!;
          if (stop.level === before.level) expect(stop.count, where).toBe(before.count + 1);
          const total = (s: ZoomStop) => Math.min(s.count, periodsAt(range, s.level).length) * MONTHS_PER_LEVEL[s.level];
          expect(total(stop), where).toBeGreaterThanOrEqual(total(before));
        }
        for (const stop of stops) {
          expect(stop.count, where).toBeLessThanOrEqual(periodsAt(range, stop.level).length);
        }
      }
    }
  });

  it('keep every card readable', () => {
    for (const width of [768, 1024, 1440, 1920]) {
      const range = tree('2y');
      for (const stop of zoomStops(range, ALL, width)) {
        const layout = layoutLevel(stop.level, stop.count, range.startDay, range, width);
        if (stop.count > countLimits(layout.total, width).min) expect(layout.slot).toBeGreaterThanOrEqual(MIN_CARD_SLOT);
      }
    }
  });

  it('are one level alone when that level is pinned', () => {
    const range = tree('2y');
    expect(zoomStops(range, ALL, WIDE, 'quarter').map(name)).toEqual(['quarter:2', 'quarter:3', 'quarter:4', 'quarter:5']);
    expect(zoomStops(range, ALL, WIDE, 'year').map(name)).toEqual(['year:2']);
    // A pin on a level the range does not have is no pin.
    const short = tree('3m');
    expect(zoomStops(short, hierarchyLevels(short), WIDE, 'year')).toEqual(zoomStops(short, hierarchyLevels(short), WIDE));
  });

  it('find the stop nearest to a level and count', () => {
    const stops = zoomStops(tree(), ALL, WIDE);
    expect(name(stops[nearestStop(stops, 'month', 4)]!)).toBe('month:4');
    expect(name(stops[nearestStop(stops, 'month', 40)]!)).toBe('month:5');
    expect(name(stops[nearestStop(stops, 'quarter', 1)]!)).toBe('quarter:2');
    expect(stopOfLevel(stops, 'quarter', 0)).toBe(4);
    expect(stopOfLevel(stops, 'quarter', 5.4)).toBe(5);
    expect(stopOfLevel(stops, 'quarter', 8)).toBe(6);
    const months = zoomStops(tree(), ALL, WIDE, 'month');
    expect(stopOfLevel(months, 'quarter', 1)).toBeNull();
    // A level the list does not have resolves to the stop showing the nearest stretch of time.
    expect(name(months[nearestStop(months, 'quarter', 1)]!)).toBe('month:3');
  });
});

describe('zoom position', () => {
  const range = tree();
  const stops = zoomStops(range, ALL, WIDE);

  it('is the index of the stop a view rests on', () => {
    stops.forEach((stop, index) => {
      const view = viewAtPosition(stops, index, range.startDay);
      expect(view).toEqual({ level: stop.level, count: stop.count, nudge: 0, edge: range.startDay });
      expect(positionOf(stops, view)).toBe(index);
    });
  });

  it('round-trips between two stops', () => {
    for (let position = 0; position <= stops.length - 1; position += 0.07) {
      const view = viewAtPosition(stops, position, range.startDay);
      expect(positionOf(stops, view)).toBeCloseTo(position, 9);
    }
    expect(positionOf(stops, viewAtPosition(stops, -3, 0))).toBe(0);
    expect(positionOf(stops, viewAtPosition(stops, 99, 0))).toBe(stops.length - 1);
  });

  it('shows more time, smoothly, all the way out', () => {
    let before = 0;
    let level: HierarchyLevel = 'month';
    const seen: HierarchyLevel[] = [level];
    for (let position = 0; position <= stops.length - 1; position += 0.01) {
      const drawn = drawnZoom(stops, viewAtPosition(stops, position, range.startDay));
      const months = drawn.count * MONTHS_PER_LEVEL[drawn.level];
      expect(months).toBeGreaterThanOrEqual(before - 1e-9);
      // No jump in the time shown, even where the level changes.
      if (before > 0) expect(months / before).toBeLessThan(1.02);
      before = months;
      if (drawn.level !== level) {
        level = drawn.level;
        seen.push(level);
      }
    }
    expect(seen).toEqual(ALL);
  });

  it('swaps the level half-way across a hand-over, with the parent on its children', () => {
    const at = stops.findIndex((stop) => stop.level === 'quarter') - 1;
    const justBefore = drawnZoom(stops, viewAtPosition(stops, at + 0.4999, range.startDay));
    const justAfter = drawnZoom(stops, viewAtPosition(stops, at + 0.5001, range.startDay));
    expect(justBefore.level).toBe('month');
    expect(justAfter.level).toBe('quarter');
    expect(justBefore.count / 3).toBeCloseTo(justAfter.count, 2);
    const children = layoutLevel('month', justBefore.count, range.startDay, range, WIDE);
    const parent = layoutLevel('quarter', justAfter.count, range.startDay, range, WIDE);
    // One quarter card covers its three month cards.
    expect(parent.slot).toBeCloseTo(children.slot * 3, 0);
  });

  it('holds a view to what the stops allow', () => {
    const narrow = zoomStops(range, ALL, 768);
    expect(resolveView(narrow, { level: 'month', count: 5, nudge: 0, edge: 7 })).toEqual({ level: 'month', count: 3, nudge: 0, edge: 7 });
    const resting: CardView = { level: 'quarter', count: 3, nudge: 0, edge: 7 };
    expect(resolveView(stops, resting)).toBe(resting);
    // Pinned to months, a view on quarters lands on the months showing about as much.
    const months = zoomStops(range, ALL, WIDE, 'month');
    expect(resolveView(months, { level: 'quarter', count: 2, nudge: 0, edge: 7 })).toEqual({ level: 'month', count: 5, nudge: 0, edge: 7 });
    // No hand-over past the last stop.
    expect(resolveView(months, { level: 'month', count: 5, nudge: 0.3, edge: 7 }).nudge).toBe(0);
  });
});

describe('moving the row', () => {
  const range = tree();
  const stops = zoomStops(range, ALL, WIDE);
  const months = periodsAt(range, 'month');
  const at = (first: number, count = 4): CardView => ({ level: 'month', count, nudge: 0, edge: months[first]!.startDay });

  it('pans one card for one slot of travel and stops at the ends', () => {
    const view = at(4);
    const layout = layoutRow(view, range, stops, WIDE);
    expect(layout.first).toBe(4);
    expect(layoutRow(panRow(view, layout, layout.slot, range), range, stops, WIDE).first).toBeCloseTo(3, 9);
    expect(layoutRow(panRow(view, layout, -layout.slot * 2.5, range), range, stops, WIDE).first).toBeCloseTo(6.5, 9);
    expect(layoutRow(panRow(view, layout, 1e6, range), range, stops, WIDE).first).toBe(0);
    expect(layoutRow(panRow(view, layout, -1e6, range), range, stops, WIDE).first).toBe(8);
  });

  it('zooms about the pointer: the day under it stays under it', () => {
    const view = at(4);
    const before = layoutRow(view, range, stops, WIDE);
    const anchorX = 700;
    const dayAt = (layout: typeof before) => dayOfIndex(range, layout.level, layout.first + (anchorX - layout.pad) / layout.slot);
    const anchorDay = dayAt(before);
    for (const position of [1.3, 2.6, 3.2, 3.49, 3.51, 4.4, 5]) {
      const next = zoomRow(view, position, anchorX, range, stops, WIDE);
      expect(positionOf(stops, next)).toBeCloseTo(position, 9);
      const after = layoutRow(next, range, stops, WIDE);
      if (after.first > 0.001 && after.first < after.total - after.count - 0.001) {
        // Months differ in length, so allow a day either way across a change of level.
        expect(Math.abs(dayAt(after) - anchorDay)).toBeLessThan(after.level === before.level ? 0.01 : 1.6);
      }
    }
  });

  it('comes to rest on whole cards at the nearest stop', () => {
    const drifting: CardView = { level: 'month', count: 3.4, nudge: 0, edge: months[4]!.startDay + 11 };
    const rest = settleView(drifting, range, stops, WIDE);
    expect(rest.level).toBe('month');
    expect(rest.count).toBe(3);
    expect(rest.nudge).toBe(0);
    expect(Number.isInteger(layoutRow(rest, range, stops, WIDE).first)).toBe(true);
    // Past half-way across a hand-over it settles on the level above.
    const across = viewAtPosition(stops, 3.7, months[4]!.startDay);
    expect(settleView(across, range, stops, WIDE)).toMatchObject({ level: 'quarter', count: 2, nudge: 0 });
    expect(settleView(viewAtPosition(stops, 3.3, months[4]!.startDay), range, stops, WIDE)).toMatchObject({ level: 'month', count: 5 });
  });

  it('keeps a period that is on screen on screen while zooming', () => {
    const december = months[11]!.startDay + 3;
    const view = at(8);
    expect(showsDay(view, december, range, stops, WIDE)).toBe(true);
    expect(showsDay(at(4), december, range, stops, WIDE)).toBe(false);
    // Zooming in about a point near the left edge would push December off the right.
    const zoomed = zoomRow(view, 0, 80, range, stops, WIDE);
    expect(showsDay(zoomed, december, range, stops, WIDE)).toBe(false);
    const kept = keepDayInView(zoomed, december, range, stops, WIDE);
    expect(showsDay(kept, december, range, stops, WIDE)).toBe(true);
    expect(positionOf(stops, kept)).toBe(0);
    // Nothing moves when the period is already in view, at any level.
    expect(keepDayInView(view, december, range, stops, WIDE)).toBe(view);
    const quarters = viewAtPosition(stops, 5, range.startDay);
    expect(keepDayInView(quarters, range.startDay + 40, range, stops, WIDE)).toBe(quarters);
    expect(showsDay(keepDayInView(quarters, december, range, stops, WIDE), december, range, stops, WIDE)).toBe(true);
  });

  it('shifts just far enough to show a period', () => {
    expect(revealIndex(4, 4, 5)).toBe(4);
    expect(revealIndex(4, 4, 2)).toBe(2);
    expect(revealIndex(4, 4, 9)).toBe(6);
    const view = at(4);
    expect(revealPeriod(view, months[6]!, range, stops, WIDE)).toBe(view);
    expect(layoutRow(revealPeriod(view, months[1]!, range, stops, WIDE), range, stops, WIDE).first).toBe(1);
    expect(layoutRow(revealPeriod(view, months[11]!, range, stops, WIDE), range, stops, WIDE).first).toBe(8);
    // A period of another level is not this row's to show.
    expect(revealPeriod(view, periodsAt(range, 'quarter')[0]!, range, stops, WIDE)).toBe(view);
  });

  it('opens on the most recent periods at the level asked for', () => {
    const opening = openingView(range, ALL, 'month', WIDE);
    expect(opening).toMatchObject({ level: 'month', count: 4, nudge: 0 });
    const layout = layoutRow(opening, range, stops, WIDE);
    expect(layout.first + layout.count).toBe(layout.total);
    expect(openingView(range, ALL, 'quarter', WIDE).level).toBe('quarter');
    // Three months have no years, so the coarsest level they do have stands in.
    const short = tree('3m');
    expect(openingView(short, hierarchyLevels(short), 'year', WIDE).level).toBe('quarter');
    expect(openingView(range, ALL, 'month', WIDE, 'half')).toMatchObject({ level: 'half', count: 2 });
  });
});

describe('keeping the place', () => {
  it('keeps the selected period on screen through every stop, out and back', () => {
    for (const preset of ['1y', '2y'] as const) {
      const range = tree(preset);
      const levels = hierarchyLevels(range);
      for (const width of [768, 1024, 1440, 1920]) {
        const stops = zoomStops(range, levels, width);
        const months = periodsAt(range, 'month');
        for (const focusAt of [0, 5, months.length - 1]) {
          const focusDay = months[focusAt]!.startDay + 9;
          let view = revealPeriod(openingView(range, levels, 'month', width), months[focusAt]!, range, stops, width);
          const start = Math.round(positionOf(stops, view));
          const path = [
            ...stops.map((_, index) => index).filter((index) => index > start),
            ...stops.map((_, index) => index).reverse().filter((index) => index >= start).slice(1),
          ];
          for (const index of path) {
            view = viewOnStop(view, stops[index]!, focusDay, range, stops, width);
            const layout = layoutRow(view, range, stops, width);
            const where = `${preset} at ${width}, month ${focusAt}, stop ${name(stops[index]!)}`;
            expect(layout.level, where).toBe(stops[index]!.level);
            expect(Number.isInteger(layout.first), where).toBe(true);
            const focus = periodsAt(range, layout.level).indexOf(periodAt(range, layout.level, focusDay)!);
            expect(focus, where).toBeGreaterThanOrEqual(layout.first);
            expect(focus, where).toBeLessThan(layout.first + layout.count);
          }
          expect(Math.round(positionOf(stops, view))).toBe(start);
        }
      }
    }
  });

  it('keeps the middle of the row when the selected period is out of sight', () => {
    const range = tree('2y');
    const stops = zoomStops(range, ALL, WIDE);
    const months = periodsAt(range, 'month');
    const view: CardView = { level: 'month', count: 4, nudge: 0, edge: months[2]!.startDay };
    const next = viewOnStop(view, stops[nearestStop(stops, 'quarter', 2)]!, months[20]!.startDay, range, stops, WIDE);
    const layout = layoutRow(next, range, stops, WIDE);
    const middle = dayOfIndex(range, 'month', 4);
    expect(dayOfIndex(range, layout.level, layout.first)).toBeLessThanOrEqual(middle);
    expect(dayOfIndex(range, layout.level, layout.first + layout.count)).toBeGreaterThan(middle);
  });

  it('finds the parent and the child a period shares its place with', () => {
    const range = tree();
    const month = periodsAt(range, 'month')[7]!;
    const quarter = relatedPeriod(range, month, 'quarter')!;
    expect(quarter.level).toBe('quarter');
    expect(month.startDay).toBeGreaterThanOrEqual(quarter.startDay);
    expect(month.spanEndDay).toBeLessThanOrEqual(quarter.spanEndDay);
    expect(relatedPeriod(range, quarter, 'year')!.level).toBe('year');
  });

  it('has no hierarchy for a custom range', () => {
    const custom = buildPeriodTree({ kind: 'custom', start: '2026-09-14', end: '2026-11-02' }, { today: TODAY });
    expect(hierarchyLevels(custom)).toEqual([]);
    expect(hierarchyLevels(tree())).toEqual(ALL);
    expect(hierarchyLevels(tree('3m'))).toEqual(['month', 'quarter']);
  });
});
