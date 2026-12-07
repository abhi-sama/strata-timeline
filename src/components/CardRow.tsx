import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { Summaries } from '../hooks';
import { formatPeriodTitle } from '../lib/format';
import {
  type HierarchyLevel,
  HIERARCHY_LEVELS,
  MONTHS_PER_LEVEL,
  type Period,
  type PeriodLevel,
  type PeriodTree,
  periodsAt,
} from '../lib/periods';
import { type RowLayout, cardX, layoutLevel, relatedPeriod, visibleRange } from '../lib/zoom';
import type { TimelineLabels } from '../types';
import { PeriodCard } from './PeriodCard';
import { type ZoomGestureHandlers, useZoomGestures } from './gestures';
import { ChevronLeft, ChevronRight } from './icons';

/** Where the cards sit. A custom range has no hierarchy, so it only needs the geometry. */
export type RowGeometry = Pick<RowLayout, 'pad' | 'slot' | 'cardWidth' | 'first' | 'count' | 'total'>;

interface CardRowProps extends ZoomGestureHandlers {
  tree: PeriodTree;
  level: PeriodLevel;
  geometry: RowGeometry;
  /** Day at the left edge of the row, to place the cards of a level on its way out. */
  edge: number;
  width: number;
  selected: Period;
  summaries: Summaries;
  showMeasures: boolean;
  showFullCardSummaries: boolean;
  reducedMotion: boolean;
  /** The row has just come on screen for a generation: its cards come up one after another. */
  entrance: boolean;
  labels: TimelineLabels;
  locale: string | undefined;
  onSelect(period: Period): void;
  /** Asks for one period to be generated again. Absent when the host does not generate. */
  onGenerate: ((period: Period) => void) | undefined;
  /** Shows the cards before or after the ones on screen. */
  onPage(direction: -1 | 1): void;
  onStepPeriod(step: -1 | 1 | 'first' | 'last'): void;
  /** +1 is one level coarser, -1 one level finer. */
  onStepLevel(step: -1 | 1): void;
  onZoomStep(direction: 'in' | 'out'): void;
}

interface Swap {
  tree: PeriodTree;
  level: PeriodLevel;
  /** The level that was on screen before this one, while its cards are still leaving. */
  from: HierarchyLevel | null;
  /** Counts swaps, so two in a row are told apart. */
  serial: number;
}

/** How long the cards of the old level take to leave and the new ones to arrive. */
const SWAP_MS = 380;

const rank = (level: PeriodLevel) => HIERARCHY_LEVELS.indexOf(level as HierarchyLevel);

interface LayerProps {
  tree: PeriodTree;
  level: PeriodLevel;
  geometry: RowGeometry;
  /** The other level in a swap and where its cards are, to pull children towards their parent. */
  counterpart: { level: HierarchyLevel; geometry: RowGeometry } | null;
  phase: 'current' | 'leaving';
  /** `merge`: finer cards give way to a coarser one. `split`: the reverse. */
  motion: 'merge' | 'split' | null;
  selected: Period;
  summaries: Summaries;
  showMeasures: boolean;
  showFullCardSummaries: boolean;
  labels: TimelineLabels;
  locale: string | undefined;
  onSelect(period: Period): void;
  onGenerate: ((period: Period) => void) | undefined;
}

function Layer({
  tree,
  level,
  geometry,
  counterpart,
  phase,
  motion,
  selected,
  summaries,
  showMeasures,
  showFullCardSummaries,
  labels,
  locale,
  onSelect,
  onGenerate,
}: LayerProps) {
  const periods = periodsAt(tree, level);
  const { from, to } = visibleRange(geometry);
  const selectedAt = periods.findIndex((period) => period.id === selected.id);
  // When the selected card is scrolled away, the first card on screen takes focus from Tab.
  const tabbableAt = selectedAt >= from && selectedAt <= to ? selectedAt : Math.max(Math.ceil(geometry.first), 0);
  const leaving = phase === 'leaving';

  const style = {
    '--slot': `${geometry.slot.toFixed(3)}px`,
    '--card-w': `${geometry.cardWidth.toFixed(3)}px`,
    '--first': geometry.first.toFixed(5),
  } as CSSProperties;

  const cards = [];
  for (let index = from; index <= to; index += 1) {
    const period = periods[index];
    if (!period) continue;
    // A child card travels part of the way to the middle of its parent, so the group reads as closing up.
    let pull = 0;
    if (counterpart && level !== 'custom' && rank(counterpart.level) > rank(level)) {
      const parent = relatedPeriod(tree, period, counterpart.level);
      const parentAt = parent ? periodsAt(tree, counterpart.level).indexOf(parent) : -1;
      if (parentAt >= 0) {
        const parentMiddle =
          cardX(counterpart.geometry, parentAt) + counterpart.geometry.cardWidth / 2;
        const middle = cardX(geometry, index) + geometry.cardWidth / 2;
        pull = (parentMiddle - middle) * 0.42;
      }
    }
    cards.push(
      <div
        key={period.id}
        className="strata-slot"
        style={{ '--i': index, '--n': index - from, '--pull': `${pull.toFixed(1)}px` } as CSSProperties}
      >
        <PeriodCard
          period={period}
          summary={summaries.get(period.id)}
          status={summaries.statusOf(period)}
          selected={!leaving && period.id === selected.id}
          tabbable={!leaving && index === tabbableAt}
          showMeasures={showMeasures}
          showFullCardSummaries={showFullCardSummaries}
          labels={labels}
          locale={locale}
          onSelect={onSelect}
          onRetry={summaries.retry}
          onGenerate={onGenerate}
        />
      </div>,
    );
  }

  return (
    <div
      className="strata-layer"
      data-level={level}
      data-phase={phase}
      data-motion={motion ?? undefined}
      style={style}
      inert={leaving}
      aria-hidden={leaving || undefined}
    >
      {cards}
    </div>
  );
}

/**
 * The row of period cards. It pans by drag, swipe and wheel, zooms by wheel
 * and pinch, and when the level changes it keeps the old level's cards on
 * screen just long enough for them to close into, or open out of, the new ones.
 */
export function CardRow(props: CardRowProps) {
  const { tree, level, geometry, edge, width, selected, summaries, labels, locale, reducedMotion } = props;
  const rowRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [swap, setSwap] = useState<Swap>({ tree, level, from: null, serial: 0 });

  // The level on screen changed: keep the previous one for the length of the swap. A new range starts clean.
  if (swap.tree !== tree) {
    setSwap({ tree, level, from: null, serial: swap.serial });
  } else if (swap.level !== level) {
    const animate = !reducedMotion && swap.level !== 'custom' && level !== 'custom';
    setSwap({ tree, level, from: animate ? (swap.level as HierarchyLevel) : null, serial: swap.serial + 1 });
  }

  const swapping = swap.from !== null;
  useEffect(() => {
    if (!swapping) return;
    const timer = window.setTimeout(() => setSwap((current) => ({ ...current, from: null })), SWAP_MS);
    return () => window.clearTimeout(timer);
  }, [swapping, swap.serial]);

  useZoomGestures(viewportRef, props, { drag: level !== 'custom' });

  // A reader moving through periods with the keyboard keeps focus on the selected card, across a change of level too.
  const keyedAt = useRef(-Infinity);
  useEffect(() => {
    // Only a selection that follows a key press moves focus; a click elsewhere leaves it alone.
    if (performance.now() - keyedAt.current > 600) return;
    keyedAt.current = -Infinity;
    rowRef.current
      ?.querySelector<HTMLElement>('.strata-layer[data-phase="current"] [aria-current="true"]')
      ?.focus({ preventScroll: true });
  }, [selected.id]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (!(event.target as HTMLElement).matches('.strata-card-title')) return;
    switch (event.key) {
      case 'ArrowLeft':
        props.onStepPeriod(-1);
        break;
      case 'ArrowRight':
        props.onStepPeriod(1);
        break;
      case 'ArrowUp':
        props.onStepLevel(1);
        break;
      case 'ArrowDown':
        props.onStepLevel(-1);
        break;
      case 'Home':
        props.onStepPeriod('first');
        break;
      case 'End':
        props.onStepPeriod('last');
        break;
      case '+':
      case '=':
        props.onZoomStep('in');
        break;
      case '-':
      case '_':
        props.onZoomStep('out');
        break;
      default:
        return;
    }
    event.preventDefault();
    keyedAt.current = performance.now();
  };

  const from = swap.from;
  const coarser = from !== null && level !== 'custom' && rank(level) > rank(from);
  // The level on its way out keeps showing the same stretch of time as the level that replaced it.
  const leavingGeometry =
    from !== null && level !== 'custom'
      ? layoutLevel(from, (geometry.count * MONTHS_PER_LEVEL[level]) / MONTHS_PER_LEVEL[from], edge, tree, width)
      : null;

  const periods = periodsAt(tree, level);
  const firstShown = periods[Math.round(geometry.first)];
  const lastShown = periods[Math.min(Math.round(geometry.first + geometry.count) - 1, periods.length - 1)];
  const unit = level === 'custom' ? '' : labels.levelsPlural[level].toLowerCase();
  const canPageBack = geometry.first > 0.01;
  const canPageOn = geometry.first + geometry.count < geometry.total - 0.01;
  const shared = {
    tree,
    selected,
    summaries,
    showMeasures: props.showMeasures,
    showFullCardSummaries: props.showFullCardSummaries,
    labels,
    locale,
    onSelect: props.onSelect,
    onGenerate: props.onGenerate,
  };

  return (
    <section
      ref={rowRef}
      className="strata-row"
      aria-roledescription="carousel"
      aria-label={level === 'custom' ? 'Summary' : `Summaries by ${labels.levels[level].toLowerCase()}`}
    >
      {level !== 'custom' ? (
        <>
          <button
            type="button"
            className="strata-row-arrow"
            data-side="start"
            aria-label={`Earlier ${unit}`}
            disabled={!canPageBack}
            onClick={() => props.onPage(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            className="strata-row-arrow"
            data-side="end"
            aria-label={`Later ${unit}`}
            disabled={!canPageOn}
            onClick={() => props.onPage(1)}
          >
            <ChevronRight />
          </button>
        </>
      ) : null}
      <div
        ref={viewportRef}
        className="strata-row-viewport"
        data-level={level}
        data-more-start={canPageBack || undefined}
        data-more-end={canPageOn || undefined}
        data-entrance={props.entrance || undefined}
        onKeyDown={handleKeyDown}
      >
        {width > 0 && from !== null && leavingGeometry ? (
          <Layer
            key={`leaving-${from}`}
            {...shared}
            level={from}
            geometry={leavingGeometry}
            counterpart={level === 'custom' ? null : { level, geometry }}
            phase="leaving"
            motion={coarser ? 'merge' : 'split'}
          />
        ) : null}
        {width > 0 ? (
          <Layer
            key={level}
            {...shared}
            level={level}
            geometry={geometry}
            counterpart={from !== null && leavingGeometry ? { level: from, geometry: leavingGeometry } : null}
            phase="current"
            motion={from === null ? null : coarser ? 'merge' : 'split'}
          />
        ) : null}
      </div>
      <p className="strata-sr-only" role="status">
        {firstShown && lastShown && level !== 'custom'
          ? `Showing ${formatPeriodTitle(firstShown, { locale })}${
              firstShown === lastShown ? '' : ` to ${formatPeriodTitle(lastShown, { locale })}`
            }`
          : ''}
      </p>
    </section>
  );
}
