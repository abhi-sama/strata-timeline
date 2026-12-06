import { clamp } from './dates';
import { type HierarchyLevel, MONTHS_PER_LEVEL, type Period, type PeriodTree } from './periods';

/**
 * Semantic zoom.
 *
 * The rail has one zoom value: a scale in pixels per day. The level the reader
 * sees is a pure function of that scale. A level is shown while one of its
 * units is at least `MIN_UNIT_PX` wide; when zooming out makes a unit narrower
 * than that, the next level up takes over.
 *
 * The scale is "virtual": it may go below the scale at which the whole range
 * fits the viewport. The rail is never drawn smaller than that fit, but the
 * virtual scale keeps falling, so zooming out past the fit keeps stepping the
 * level up to the coarsest one.
 */

export const AVERAGE_MONTH_DAYS = 30.4375;

/** A unit narrower than this hands over to the next level up. */
export const MIN_UNIT_PX = 76;

/** Octaves beyond the outermost hand-over points over which the position settles. */
const SETTLE_OCTAVES = 0.75;

/** Space kept clear at both ends of the rail. */
export const RAIL_PADDING = 16;

export interface RailView {
  /** Virtual scale, pixels per day. */
  scale: number;
  /** Day number (fractional) at the centre of the viewport. */
  center: number;
}

export interface RailLayout {
  /** Scale the rail is drawn at: the virtual scale, but never below the fit. */
  scale: number;
  /** Pixels the content is shifted left. */
  scrollX: number;
  contentWidth: number;
}

export function unitDays(level: HierarchyLevel): number {
  return MONTHS_PER_LEVEL[level] * AVERAGE_MONTH_DAYS;
}

/** Scale below which `level` hands over to the next level up. */
export function handOverScale(level: HierarchyLevel): number {
  return MIN_UNIT_PX / unitDays(level);
}

/**
 * Continuous position of a scale among `levels` (finest first): 0 is the
 * finest level, `levels.length - 1` the coarsest, and `i + 0.5` is exactly the
 * scale at which level `i` hands over to level `i + 1`.
 */
export function levelPosition(scale: number, levels: readonly HierarchyLevel[]): number {
  const last = levels.length - 1;
  if (last <= 0) return 0;
  const logScale = Math.log2(scale);
  // Hand-over points, in descending scale order: boundary[i] sits between level i and i + 1.
  const boundaries = levels.slice(0, last).map((level) => Math.log2(handOverScale(level)));

  const first = boundaries[0]!;
  if (logScale >= first) {
    return 0.5 - 0.5 * clamp((logScale - first) / SETTLE_OCTAVES, 0, 1);
  }
  const final = boundaries[last - 1]!;
  if (logScale <= final) {
    return last - 0.5 + 0.5 * clamp((final - logScale) / SETTLE_OCTAVES, 0, 1);
  }
  for (let index = 0; index < last - 1; index += 1) {
    const upper = boundaries[index]!;
    const lower = boundaries[index + 1]!;
    if (logScale < upper && logScale >= lower) {
      return index + 0.5 + (upper - logScale) / (upper - lower);
    }
  }
  return last;
}

/** Index into `levels` of the level shown at `scale`. */
export function levelIndexForScale(scale: number, levels: readonly HierarchyLevel[]): number {
  const last = levels.length - 1;
  let index = 0;
  while (index < last && scale < handOverScale(levels[index]!)) index += 1;
  return index;
}

export function levelForScale(scale: number, levels: readonly HierarchyLevel[]): HierarchyLevel {
  return levels[levelIndexForScale(scale, levels)]!;
}

/** Scale at which the whole range fits the viewport. */
export function fitScale(tree: PeriodTree, viewportWidth: number): number {
  const days = tree.endDay - tree.startDay + 1;
  return Math.max(viewportWidth - RAIL_PADDING * 2, 1) / days;
}

/** The band of scales over which `level` is the one shown: `[min, max)`. */
export function scaleBandForLevel(
  level: HierarchyLevel,
  levels: readonly HierarchyLevel[],
): { min: number; max: number } {
  const index = levels.indexOf(level);
  const last = levels.length - 1;
  const settle = 2 ** SETTLE_OCTAVES;
  const max = index <= 0 ? Number.POSITIVE_INFINITY : handOverScale(levels[index - 1]!);
  const min = index >= last ? handOverScale(levels[last - 1] ?? levels[0]!) / settle : handOverScale(level);
  return { min, max };
}

/**
 * The scale to move to when the reader asks for `level` by name. If the whole
 * range fits the viewport at that level, that fit is the natural view. Otherwise
 * it is a scale comfortably inside the level's band.
 */
export function scaleForLevel(level: HierarchyLevel, levels: readonly HierarchyLevel[], fit: number): number {
  if (levels.length <= 1) return fit;
  if (levelForScale(fit, levels) === level) return fit;
  const index = levels.indexOf(level);
  const last = levels.length - 1;
  if (index <= 0) return handOverScale(levels[0]!) * 1.5;
  if (index >= last) return handOverScale(levels[last - 1]!) / 1.5;
  const { min, max } = scaleBandForLevel(level, levels);
  return Math.sqrt(min * max);
}

/** Limits of the virtual scale for a tree in a viewport. */
export function scaleLimits(
  levels: readonly HierarchyLevel[],
  fit: number,
  viewportWidth: number,
): { min: number; max: number } {
  const closest = Math.max(viewportWidth * 0.8, 240) / AVERAGE_MONTH_DAYS;
  const max = Math.max(closest, fit);
  if (levels.length <= 1) return { min: fit, max };
  const coarsest = scaleBandForLevel(levels[levels.length - 1]!, levels).min;
  return { min: Math.min(coarsest, fit), max };
}

/** Where the rail is drawn for a view: its real scale and how far it is scrolled. */
export function layoutRail(view: RailView, tree: PeriodTree, viewportWidth: number): RailLayout {
  const fit = fitScale(tree, viewportWidth);
  const scale = Math.max(view.scale, fit);
  const days = tree.endDay - tree.startDay + 1;
  const contentWidth = days * scale + RAIL_PADDING * 2;
  const centerX = RAIL_PADDING + (view.center - tree.startDay) * scale;
  const scrollX = clamp(centerX - viewportWidth / 2, 0, Math.max(contentWidth - viewportWidth, 0));
  return { scale, scrollX, contentWidth };
}

/** Viewport x of the start of `day`. */
export function dayToX(day: number, tree: PeriodTree, layout: RailLayout): number {
  return RAIL_PADDING + (day - tree.startDay) * layout.scale - layout.scrollX;
}

/** Day (fractional) under viewport x. */
export function xToDay(x: number, tree: PeriodTree, layout: RailLayout): number {
  return tree.startDay + (x + layout.scrollX - RAIL_PADDING) / layout.scale;
}

/** Keeps a view's centre where the rail can actually scroll, so panning never builds up hidden travel. */
export function normaliseView(view: RailView, tree: PeriodTree, viewportWidth: number): RailView {
  const layout = layoutRail(view, tree, viewportWidth);
  const center = xToDay(viewportWidth / 2, tree, layout);
  return { scale: view.scale, center };
}

/**
 * The level the reader sees. In Auto (`pinned` is null) zoom decides. With a
 * level pinned, that level holds whatever the scale, as long as the range has it.
 */
export function resolveLevel(
  scale: number,
  levels: readonly HierarchyLevel[],
  pinned: HierarchyLevel | null,
): HierarchyLevel {
  if (pinned && levels.includes(pinned)) return pinned;
  if (pinned) return levels[levels.length - 1]!;
  return levelForScale(scale, levels);
}

/**
 * Changes the scale while keeping the day under `anchorX` where it is. With a
 * level pinned there is nothing below the fit to zoom out to, so the fit is the floor.
 */
export function zoomAt(
  view: RailView,
  nextScale: number,
  anchorX: number,
  tree: PeriodTree,
  viewportWidth: number,
  levels: readonly HierarchyLevel[],
  pinned = false,
): RailView {
  const fit = fitScale(tree, viewportWidth);
  const limits = scaleLimits(levels, fit, viewportWidth);
  const scale = clamp(nextScale, pinned ? Math.max(limits.min, fit) : limits.min, limits.max);
  const before = layoutRail(view, tree, viewportWidth);
  const anchorDay = xToDay(anchorX, tree, before);
  const drawn = Math.max(scale, fit);
  const center = anchorDay + (viewportWidth / 2 - anchorX) / drawn;
  return normaliseView({ scale, center }, tree, viewportWidth);
}

/** Moves the rail by `deltaX` pixels (positive drags the content right, towards earlier dates). */
export function panBy(view: RailView, deltaX: number, tree: PeriodTree, viewportWidth: number): RailView {
  const layout = layoutRail(view, tree, viewportWidth);
  const center = xToDay(viewportWidth / 2, tree, layout) - deltaX / layout.scale;
  return normaliseView({ scale: view.scale, center }, tree, viewportWidth);
}

/** Shifts a view just far enough that `period` is inside the viewport. */
export function revealPeriod(view: RailView, period: Period, tree: PeriodTree, viewportWidth: number): RailView {
  const layout = layoutRail(view, tree, viewportWidth);
  const margin = Math.min(48, viewportWidth * 0.08);
  const left = dayToX(period.startDay, tree, layout);
  const right = dayToX(period.spanEndDay + 1, tree, layout);
  const width = right - left;
  let shift = 0;
  if (width > viewportWidth - margin * 2) {
    shift = (left + right) / 2 - viewportWidth / 2;
  } else if (left < margin) {
    shift = left - margin;
  } else if (right > viewportWidth - margin) {
    shift = right - (viewportWidth - margin);
  }
  if (shift === 0) return view;
  const next = panBy(view, -shift, tree, viewportWidth);
  // Already against the end of the rail: there is nowhere further to go.
  return Math.abs(layoutRail(next, tree, viewportWidth).scrollX - layout.scrollX) < 0.01 ? view : next;
}

/** The view a range opens with: the requested level, scrolled to the most recent period. */
export function openingView(
  tree: PeriodTree,
  levels: readonly HierarchyLevel[],
  preferredLevel: HierarchyLevel,
  viewportWidth: number,
): RailView {
  const fit = fitScale(tree, viewportWidth);
  const level = levels.includes(preferredLevel) ? preferredLevel : levels[levels.length - 1]!;
  const scale = scaleForLevel(level, levels, fit);
  return normaliseView({ scale, center: tree.endDay + 1 }, tree, viewportWidth);
}

/**
 * How much of the rail's emphasis each level's row gets at a position, as
 * weights that sum to 1. Rows hold steady around each level and trade places
 * in a band around each hand-over point.
 */
export function rowWeights(position: number, count: number): number[] {
  const settled = settledPosition(position);
  return Array.from({ length: count }, (_, index) => clamp(1 - Math.abs(settled - index), 0, 1));
}

/**
 * A level position that rests exactly on each level and only moves in a band
 * around each hand-over point. Rows and depth follow this, so nothing drifts
 * while the reader zooms within a level.
 */
export function settledPosition(position: number): number {
  const base = Math.floor(position);
  return base + smoothstep(clamp((position - base - 0.2) / 0.6, 0, 1));
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Hierarchy levels of a tree, or an empty list for a custom range. */
export function hierarchyLevels(tree: PeriodTree): HierarchyLevel[] {
  return tree.levels.filter((level): level is HierarchyLevel => level !== 'custom');
}
