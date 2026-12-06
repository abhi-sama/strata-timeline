import { clamp } from './dates';
import { type HierarchyLevel, MONTHS_PER_LEVEL, type Period, type PeriodTree, periodAt, periodsAt } from './periods';

/**
 * Semantic zoom for a row of period cards.
 *
 * The row rests on a "stop": a level and a whole number of cards. Zooming out
 * first fits more cards of the same level, then hands over to the next level
 * up, whose cards take the place of the cards they are built from. The stops
 * for a range and a row width form one ordered list, most detail first, and a
 * single number, the position in that list, says where the zoom is. Between
 * two stops the position is fractional: a gesture moves it freely and lets go
 * on the nearest stop.
 *
 * Where the row is in time is kept as a day, not as a card index, so the
 * reader's place survives a change of level.
 */

/** Space between two cards. */
export const CARD_GAP = 14;

/** A card slot (card plus gap) narrower than this hands over to the next level up. */
export const MIN_CARD_SLOT = 244;

/** The slot width a range opens at, near enough. */
export const COMFORT_CARD_SLOT = 350;

/** Rows narrower than this may show a single card; wider rows always show at least two. */
const SINGLE_CARD_ROW = 560;

export interface ZoomStop {
  level: HierarchyLevel;
  /** Whole cards visible. */
  count: number;
}

export interface CardView {
  level: HierarchyLevel;
  /** Cards visible. A whole number at rest; fractional while the window is being resized. */
  count: number;
  /**
   * Progress across the hand-over to a neighbouring level, in stops: above 0
   * towards the coarser level, below 0 towards the finer one. 0 anywhere else.
   */
  nudge: number;
  /** Day (fractional) at the left edge of the row. */
  edge: number;
}

export interface RowLayout {
  /** The level drawn. */
  level: HierarchyLevel;
  /** Cards visible, fractional while zooming. */
  count: number;
  /** Cards at this level. */
  total: number;
  /** Space kept clear at both ends of the row. */
  pad: number;
  /** Distance from one card's left edge to the next. */
  slot: number;
  cardWidth: number;
  /** Index (fractional) of the card at the left edge. */
  first: number;
}

/** Space kept clear at both ends of the row, and beside everything aligned with it. */
export function rowPadding(width: number): number {
  return Math.round(clamp(width * 0.022, 24, 32));
}

/** The width `count` slots share: the row inside its padding, plus the gap the last card does not need. */
function rowSpan(width: number): number {
  return Math.max(width - rowPadding(width) * 2, 1) + CARD_GAP;
}

/** The fewest and the most cards of a level that a row can rest on. */
export function countLimits(total: number, width: number): { min: number; max: number } {
  const inner = width - rowPadding(width) * 2;
  const min = Math.min(total, inner >= SINGLE_CARD_ROW ? 2 : 1);
  const max = Math.max(min, Math.min(total, Math.floor(rowSpan(width) / MIN_CARD_SLOT)));
  return { min, max };
}

/**
 * The stops for a range in a row, most detail first. With a level pinned they
 * are that level's alone. Otherwise each level contributes the counts that
 * show more time than the stop before, and always at least one stop of its own.
 */
export function zoomStops(
  tree: PeriodTree,
  levels: readonly HierarchyLevel[],
  width: number,
  pinned: HierarchyLevel | null = null,
): ZoomStop[] {
  const stops: ZoomStop[] = [];
  const chain = pinned && levels.includes(pinned) ? [pinned] : levels;
  let months = 0;
  for (const level of chain) {
    const { min, max } = countLimits(periodsAt(tree, level).length, width);
    const per = MONTHS_PER_LEVEL[level];
    const counts: number[] = [];
    for (let count = min; count <= max; count += 1) {
      if (count * per > months) counts.push(count);
    }
    if (counts.length === 0) counts.push(max);
    for (const count of counts) stops.push({ level, count });
    months = counts[counts.length - 1]! * per;
  }
  return stops;
}

/** First and last index of a level's stops, or null when the list has none. */
function levelSpan(stops: readonly ZoomStop[], level: HierarchyLevel): { first: number; last: number } | null {
  let first = -1;
  let last = -1;
  stops.forEach((stop, index) => {
    if (stop.level !== level) return;
    if (first < 0) first = index;
    last = index;
  });
  return first < 0 ? null : { first, last };
}

/** Index of the stop nearest to a level and count: the same level when the list has it, else the nearest in time shown. */
export function nearestStop(stops: readonly ZoomStop[], level: HierarchyLevel, count: number): number {
  const span = levelSpan(stops, level);
  if (span) return clamp(span.first + Math.round(count) - stops[span.first]!.count, span.first, span.last);
  const months = count * MONTHS_PER_LEVEL[level];
  let best = 0;
  stops.forEach((stop, index) => {
    const distance = Math.abs(Math.log((stop.count * MONTHS_PER_LEVEL[stop.level]) / months));
    const bestStop = stops[best]!;
    if (distance < Math.abs(Math.log((bestStop.count * MONTHS_PER_LEVEL[bestStop.level]) / months))) best = index;
  });
  return best;
}

/** Where a view is in the list of stops, fractional between two of them. */
export function positionOf(stops: readonly ZoomStop[], view: Pick<CardView, 'level' | 'count' | 'nudge'>): number {
  const span = levelSpan(stops, view.level);
  if (!span) return nearestStop(stops, view.level, view.count);
  if (view.nudge !== 0) return clamp((view.nudge > 0 ? span.last : span.first) + view.nudge, 0, stops.length - 1);
  for (let index = span.first; index < span.last; index += 1) {
    const from = stops[index]!.count;
    const to = stops[index + 1]!.count;
    if (view.count <= from) return index;
    if (view.count < to) return index + Math.log(view.count / from) / Math.log(to / from);
  }
  return view.count <= stops[span.first]!.count ? span.first : span.last;
}

/** The view at a position in the list of stops, keeping its place in time. */
export function viewAtPosition(stops: readonly ZoomStop[], position: number, edge: number): CardView {
  const last = stops.length - 1;
  const at = clamp(position, 0, last);
  const index = Math.min(Math.floor(at), Math.max(last - 1, 0));
  const from = stops[index]!;
  const to = stops[Math.min(index + 1, last)]!;
  const t = at - index;
  if (t === 0 || from === to) return { level: from.level, count: from.count, nudge: 0, edge };
  if (t === 1) return { level: to.level, count: to.count, nudge: 0, edge };
  if (from.level === to.level) {
    return { level: from.level, count: from.count * (to.count / from.count) ** t, nudge: 0, edge };
  }
  return t < 0.5
    ? { level: from.level, count: from.count, nudge: t, edge }
    : { level: to.level, count: to.count, nudge: t - 1, edge };
}

/**
 * The level and number of cards a view is drawn with. Across a hand-over the
 * time shown changes smoothly and the level swaps half-way, so a parent card
 * arrives exactly where its children were.
 */
export function drawnZoom(stops: readonly ZoomStop[], view: CardView): { level: HierarchyLevel; count: number } {
  const span = levelSpan(stops, view.level);
  if (!span) {
    const stop = stops[nearestStop(stops, view.level, view.count)]!;
    return { level: stop.level, count: stop.count };
  }
  if (view.nudge === 0 || stops.length < 2) {
    return { level: view.level, count: clamp(view.count, stops[span.first]!.count, stops[span.last]!.count) };
  }
  const position = positionOf(stops, view);
  const index = Math.min(Math.floor(position), stops.length - 2);
  const from = stops[index]!;
  const to = stops[index + 1]!;
  const t = position - index;
  if (from.level === to.level) return { level: from.level, count: from.count * (to.count / from.count) ** t };
  const fromMonths = from.count * MONTHS_PER_LEVEL[from.level];
  const toMonths = to.count * MONTHS_PER_LEVEL[to.level];
  const months = fromMonths * (toMonths / fromMonths) ** t;
  const level = t < 0.5 ? from.level : to.level;
  return { level, count: months / MONTHS_PER_LEVEL[level] };
}

/** A view the current stops can hold: a level the range has and a count within that level's stops. */
export function resolveView(stops: readonly ZoomStop[], view: CardView): CardView {
  const span = levelSpan(stops, view.level);
  if (!span) {
    const stop = stops[nearestStop(stops, view.level, view.count)]!;
    return { level: stop.level, count: stop.count, nudge: 0, edge: view.edge };
  }
  const count = clamp(view.count, stops[span.first]!.count, stops[span.last]!.count);
  // A hand-over only exists towards a neighbouring level.
  const open = view.nudge > 0 ? span.last < stops.length - 1 : view.nudge < 0 ? span.first > 0 : true;
  if (count === view.count && open) return view;
  return { ...view, count, nudge: open ? view.nudge : 0 };
}

/** Index (fractional) of a day among the periods of a level. */
export function indexOfDay(tree: PeriodTree, level: HierarchyLevel, day: number): number {
  const periods = periodsAt(tree, level);
  for (let index = 0; index < periods.length; index += 1) {
    const period = periods[index]!;
    const end = period.spanEndDay + 1;
    if (day < end || index === periods.length - 1) return index + (day - period.startDay) / (end - period.startDay);
  }
  return 0;
}

/** The day at an index (fractional) among the periods of a level. */
export function dayOfIndex(tree: PeriodTree, level: HierarchyLevel, index: number): number {
  const periods = periodsAt(tree, level);
  const at = clamp(Math.floor(index), 0, periods.length - 1);
  const period = periods[at]!;
  return period.startDay + (index - at) * (period.spanEndDay + 1 - period.startDay);
}

/** Where the cards of `level` sit when `count` of them share the row and the row starts at `edge`. */
export function layoutLevel(
  level: HierarchyLevel,
  count: number,
  edge: number,
  tree: PeriodTree,
  width: number,
): RowLayout {
  const total = periodsAt(tree, level).length;
  const pad = rowPadding(width);
  // Never more cards than there are, so the row is always full.
  const shown = Math.max(Math.min(count, total), 0.5);
  const slot = rowSpan(width) / shown;
  const first = clamp(indexOfDay(tree, level, edge), 0, Math.max(total - shown, 0));
  return { level, count: shown, total, pad, slot, cardWidth: slot - CARD_GAP, first };
}

export function layoutRow(view: CardView, tree: PeriodTree, stops: readonly ZoomStop[], width: number): RowLayout {
  const { level, count } = drawnZoom(stops, view);
  return layoutLevel(level, count, view.edge, tree, width);
}

/** Viewport x of the left edge of the card at `index`. */
export function cardX(layout: Pick<RowLayout, 'pad' | 'first' | 'slot'>, index: number): number {
  return layout.pad + (index - layout.first) * layout.slot;
}

/** Moves the row by `deltaX` pixels (positive drags the cards right, towards earlier periods). */
export function panRow(view: CardView, layout: RowLayout, deltaX: number, tree: PeriodTree): CardView {
  const first = clamp(layout.first - deltaX / layout.slot, 0, Math.max(layout.total - layout.count, 0));
  return { ...view, edge: dayOfIndex(tree, layout.level, first) };
}

/** Moves the zoom to `position` while keeping the day under `anchorX` where it is. */
export function zoomRow(
  view: CardView,
  position: number,
  anchorX: number,
  tree: PeriodTree,
  stops: readonly ZoomStop[],
  width: number,
): CardView {
  const before = layoutRow(view, tree, stops, width);
  const anchorDay = dayOfIndex(tree, before.level, before.first + (anchorX - before.pad) / before.slot);
  const next = viewAtPosition(stops, position, view.edge);
  const zoom = drawnZoom(stops, next);
  const after = layoutLevel(zoom.level, zoom.count, view.edge, tree, width);
  const first = indexOfDay(tree, zoom.level, anchorDay) - (anchorX - after.pad) / after.slot;
  return { ...next, edge: dayOfIndex(tree, zoom.level, clamp(first, 0, Math.max(after.total - after.count, 0))) };
}

/** Whether the period of the drawn level that holds `day` is wholly on screen. */
export function showsDay(view: CardView, day: number, tree: PeriodTree, stops: readonly ZoomStop[], width: number): boolean {
  const layout = layoutRow(view, tree, stops, width);
  const index = Math.floor(clamp(indexOfDay(tree, layout.level, day), 0, layout.total - 1));
  return index >= layout.first - 0.01 && index + 1 <= layout.first + layout.count + 0.01;
}

/** A view shifted just far enough that the period holding `day` is wholly on screen, whatever level is drawn. */
export function keepDayInView(
  view: CardView,
  day: number,
  tree: PeriodTree,
  stops: readonly ZoomStop[],
  width: number,
): CardView {
  const layout = layoutRow(view, tree, stops, width);
  const index = Math.floor(clamp(indexOfDay(tree, layout.level, day), 0, layout.total - 1));
  // With less than one card showing, the card's left edge is what stays.
  const first = clamp(layout.first, Math.min(index + 1 - layout.count, index), index);
  if (Math.abs(first - layout.first) < 1e-9) return view;
  return { ...view, edge: dayOfIndex(tree, layout.level, clamp(first, 0, Math.max(layout.total - layout.count, 0))) };
}

/** The first card of a row of `count` after shifting it just far enough to show the card at `index`. */
export function revealIndex(first: number, count: number, index: number): number {
  if (index < first) return index;
  if (index > first + count - 1) return index - count + 1;
  return first;
}

/** The resting view nearest to a view: the nearest stop, with whole cards and the same middle in time. */
export function settleView(view: CardView, tree: PeriodTree, stops: readonly ZoomStop[], width: number): CardView {
  const stop = stops[Math.round(positionOf(stops, view))]!;
  const now = layoutRow(view, tree, stops, width);
  const middle = dayOfIndex(tree, now.level, now.first + now.count / 2);
  const total = periodsAt(tree, stop.level).length;
  const count = Math.min(stop.count, total);
  const first = clamp(Math.round(indexOfDay(tree, stop.level, middle) - count / 2), 0, total - count);
  return { level: stop.level, count: stop.count, nudge: 0, edge: dayOfIndex(tree, stop.level, first) };
}

/**
 * The resting view on `stop` that keeps the reader's place. When the period
 * holding `focusDay` is on screen it stays where it is across the row;
 * otherwise the middle of the row stays put.
 */
export function viewOnStop(
  view: CardView,
  stop: ZoomStop,
  focusDay: number,
  tree: PeriodTree,
  stops: readonly ZoomStop[],
  width: number,
): CardView {
  const now = layoutRow(view, tree, stops, width);
  const total = periodsAt(tree, stop.level).length;
  const count = Math.min(stop.count, total);
  const focusNow = Math.floor(clamp(indexOfDay(tree, now.level, focusDay), 0, now.total - 1));
  const across = (focusNow + 0.5 - now.first) / now.count;
  let first: number;
  if (across > 0 && across < 1) {
    const focus = Math.floor(clamp(indexOfDay(tree, stop.level, focusDay), 0, total - 1));
    first = revealIndex(clamp(Math.round(focus + 0.5 - across * count), 0, total - count), count, focus);
  } else {
    const middle = dayOfIndex(tree, now.level, now.first + now.count / 2);
    first = Math.round(indexOfDay(tree, stop.level, middle) - count / 2);
  }
  first = clamp(first, 0, total - count);
  return { level: stop.level, count: stop.count, nudge: 0, edge: dayOfIndex(tree, stop.level, first) };
}

/** A view shifted just far enough that `period` is on screen. */
export function revealPeriod(
  view: CardView,
  period: Period,
  tree: PeriodTree,
  stops: readonly ZoomStop[],
  width: number,
): CardView {
  if (period.level === 'custom') return view;
  const layout = layoutRow(view, tree, stops, width);
  if (layout.level !== period.level) return view;
  const index = periodsAt(tree, period.level).indexOf(period);
  const count = Math.round(layout.count);
  const first = revealIndex(Math.round(layout.first), count, index);
  if (first === layout.first) return view;
  return { ...view, edge: dayOfIndex(tree, layout.level, clamp(first, 0, Math.max(layout.total - count, 0))) };
}

/** The stop of `level` nearest to a position in the list. */
export function stopOfLevel(stops: readonly ZoomStop[], level: HierarchyLevel, position: number): number | null {
  const span = levelSpan(stops, level);
  return span ? clamp(Math.round(position), span.first, span.last) : null;
}

/** The view a range opens with: the requested level at a comfortable width, on the most recent periods. */
export function openingView(
  tree: PeriodTree,
  levels: readonly HierarchyLevel[],
  preferredLevel: HierarchyLevel,
  width: number,
  pinned: HierarchyLevel | null = null,
): CardView {
  const stops = zoomStops(tree, levels, width, pinned);
  const level = pinned ?? (levels.includes(preferredLevel) ? preferredLevel : levels[levels.length - 1]!);
  const stop = stops[nearestStop(stops, level, rowSpan(width) / COMFORT_CARD_SLOT)]!;
  const total = periodsAt(tree, stop.level).length;
  return {
    level: stop.level,
    count: stop.count,
    nudge: 0,
    edge: dayOfIndex(tree, stop.level, Math.max(total - stop.count, 0)),
  };
}

/** The periods a row shows, with room either side for cards about to scroll in. */
export function visibleRange(
  layout: Pick<RowLayout, 'first' | 'count' | 'total'>,
  margin = 1,
): { from: number; to: number } {
  return {
    from: Math.max(Math.floor(layout.first) - margin, 0),
    to: Math.min(Math.ceil(layout.first + layout.count) - 1 + margin, layout.total - 1),
  };
}

/** The period of `level` a period belongs to or is built from, by its place in time. */
export function relatedPeriod(tree: PeriodTree, period: Period, level: HierarchyLevel): Period | null {
  return periodAt(tree, level, Math.floor((period.startDay + period.spanEndDay) / 2));
}

/** Hierarchy levels of a tree, or an empty list for a custom range. */
export function hierarchyLevels(tree: PeriodTree): HierarchyLevel[] {
  return tree.levels.filter((level): level is HierarchyLevel => level !== 'custom');
}
