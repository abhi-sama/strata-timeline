import { type CSSProperties, type KeyboardEvent, type RefObject, useEffect, useId, useRef, useState } from 'react';
import type { Summaries } from '../hooks';
import { clamp } from '../lib/dates';
import { formatPeriod, formatPeriodShort, railYear } from '../lib/format';
import { type HierarchyLevel, type Period, type PeriodTree, periodsAt } from '../lib/periods';
import { type RailView, dayToX, layoutRail, levelPosition, rowWeights, settledPosition } from '../lib/zoom';
import type { TimelineLabels } from '../types';

export interface RailHandlers {
  /** A gesture began: stop anything that is still moving the rail. */
  onGestureStart(): void;
  onPan(deltaX: number): void;
  onZoom(factor: number, anchorX: number): void;
  /** The reader let go while moving, at `velocity` pixels per millisecond. */
  onFling(velocity: number): void;
}

interface RailProps extends RailHandlers {
  tree: PeriodTree;
  levels: HierarchyLevel[];
  view: RailView;
  width: number;
  activeLevel: HierarchyLevel;
  /** True while the reader has pinned the level, so the rows hold still. */
  pinned: boolean;
  selected: Period;
  /** Ancestors and descendants of the selected period. */
  lineage: ReadonlySet<string>;
  todayDay: number;
  summaries: Summaries;
  locale: string | undefined;
  labels: TimelineLabels;
  onSelect(period: Period): void;
  onStepPeriod(step: -1 | 1 | 'first' | 'last'): void;
  /** +1 is one level coarser, -1 one level finer. */
  onStepLevel(step: -1 | 1): void;
  onZoomStep(direction: 'in' | 'out'): void;
}

type GestureEventLike = Event & { scale: number; clientX: number };

/** Pointer, wheel and pinch handling for the rail viewport. */
function useRailGestures(viewportRef: RefObject<HTMLDivElement | null>, handlers: RailHandlers) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;

    const pointers = new Map<number, { x: number; y: number }>();
    let dragging = false;
    let suppressClick = false;
    let startX = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let pinchDistance = 0;
    let pinchMiddle = 0;
    let gestureScale = 1;

    const localX = (clientX: number) => clientX - element.getBoundingClientRect().left;
    const pair = () => {
      const [a, b] = [...pointers.values()];
      return { distance: Math.hypot(a!.x - b!.x, a!.y - b!.y), middle: (a!.x + b!.x) / 2 };
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      latest.current.onGestureStart();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) {
        dragging = false;
        suppressClick = false;
        startX = lastX = event.clientX;
        lastTime = event.timeStamp;
        velocity = 0;
      } else if (pointers.size === 2) {
        const { distance, middle } = pair();
        pinchDistance = distance;
        pinchMiddle = middle;
        dragging = true;
        suppressClick = true;
        for (const id of pointers.keys()) element.setPointerCapture(id);
        element.dataset.dragging = 'true';
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const pointer = pointers.get(event.pointerId);
      if (!pointer) return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;

      if (pointers.size === 1) {
        if (!dragging) {
          // A small movement is still a click or a tap.
          if (Math.abs(event.clientX - startX) < 5) return;
          dragging = true;
          suppressClick = true;
          element.setPointerCapture(event.pointerId);
          element.dataset.dragging = 'true';
        }
        const deltaX = event.clientX - lastX;
        const elapsed = Math.max(event.timeStamp - lastTime, 1);
        velocity = 0.7 * (deltaX / elapsed) + 0.3 * velocity;
        lastX = event.clientX;
        lastTime = event.timeStamp;
        latest.current.onPan(deltaX);
      } else if (pointers.size === 2) {
        const { distance, middle } = pair();
        if (pinchDistance > 0 && distance > 0) latest.current.onZoom(distance / pinchDistance, localX(middle));
        latest.current.onPan(middle - pinchMiddle);
        pinchDistance = distance;
        pinchMiddle = middle;
      }
    };

    const onPointerEnd = (event: PointerEvent) => {
      if (!pointers.delete(event.pointerId)) return;
      if (pointers.size === 1) {
        // One finger lifted from a pinch: carry on as a drag from where the other finger is.
        const [remaining] = [...pointers.values()];
        lastX = remaining!.x;
        lastTime = event.timeStamp;
        velocity = 0;
        return;
      }
      if (pointers.size > 0) return;
      if (dragging) {
        delete element.dataset.dragging;
        const recent = event.timeStamp - lastTime < 90;
        if (event.type === 'pointerup' && recent && Math.abs(velocity) > 0.08) latest.current.onFling(velocity);
      }
      dragging = false;
    };

    // The click that ends a drag must not select the period under the pointer.
    const onClickCapture = (event: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      latest.current.onGestureStart();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientWidth : 1;
      const deltaX = event.deltaX * unit;
      const deltaY = event.deltaY * unit;
      if (event.ctrlKey) {
        // Trackpad pinch arrives as a wheel event with the control key set.
        latest.current.onZoom(Math.exp(-deltaY * 0.012), localX(event.clientX));
      } else if (event.shiftKey || Math.abs(deltaX) > Math.abs(deltaY)) {
        latest.current.onPan(-(Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY));
      } else {
        latest.current.onZoom(Math.exp(-deltaY * 0.0028), localX(event.clientX));
      }
    };

    // Safari reports trackpad pinch through its own gesture events.
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      gestureScale = 1;
      latest.current.onGestureStart();
    };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      if (pointers.size > 0) return;
      const gesture = event as GestureEventLike;
      if (gesture.scale > 0) latest.current.onZoom(gesture.scale / gestureScale, localX(gesture.clientX));
      gestureScale = gesture.scale;
    };

    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerEnd);
    element.addEventListener('pointercancel', onPointerEnd);
    element.addEventListener('click', onClickCapture, true);
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('gesturestart', onGestureStart);
    element.addEventListener('gesturechange', onGestureChange);
    return () => {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerEnd);
      element.removeEventListener('pointercancel', onPointerEnd);
      element.removeEventListener('click', onClickCapture, true);
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('gesturestart', onGestureStart);
      element.removeEventListener('gesturechange', onGestureChange);
    };
  }, [viewportRef]);
}

function sizeOf(width: number): 'xs' | 'sm' | 'md' | 'lg' {
  if (width < 30) return 'xs';
  if (width < 72) return 'sm';
  if (width < 168) return 'md';
  return 'lg';
}

export function Rail(props: RailProps) {
  const { tree, levels, view, width, activeLevel, selected, lineage, todayDay, summaries, locale, labels } =
    props;
  const railRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const helpId = useId();

  useRailGestures(viewportRef, props);

  // A reader moving through periods with the keyboard keeps focus on the selected one.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || !rail.contains(document.activeElement)) return;
    rail.querySelector<HTMLElement>('[aria-current="true"]')?.focus({ preventScroll: true });
  }, [selected.id]);

  const layout = layoutRail(view, tree, width);
  // With the level pinned the rows rest on it; otherwise they follow the zoom.
  const position = props.pinned
    ? levels.indexOf(activeLevel)
    : settledPosition(levelPosition(view.scale, levels));
  const weights = rowWeights(position, levels.length);
  const format = { locale };
  // A pinned level eases into place in CSS. Its row drops its transform once that has finished.
  const [easedTo, setEasedTo] = useState(position);
  const atRest = !props.pinned || easedTo === position;

  // Volume is drawn relative to the busiest period of the same level.
  const peaks = new Map<HierarchyLevel, number>();
  for (const level of levels) {
    let peak = 0;
    for (const period of periodsAt(tree, level)) peak = Math.max(peak, summaries.get(period.id)?.activity ?? 0);
    peaks.set(level, peak);
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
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
  };

  const todayX = dayToX(todayDay + 1, tree, layout);
  const showToday = width > 0 && todayX > 0 && todayX < width;
  const selectedMiddle =
    (dayToX(selected.startDay, tree, layout) + dayToX(selected.spanEndDay + 1, tree, layout)) / 2;
  const vanishX = Math.min(Math.max(selectedMiddle, 0), width);

  return (
    <div
      ref={railRef}
      className="strata-rail"
      role="group"
      aria-label="Timeline"
      aria-describedby={helpId}
      onKeyDown={handleKeyDown}
    >
      <p id={helpId} className="strata-sr-only">
        Left and right arrows move between periods. Up and down arrows change level. Plus and minus zoom.
      </p>
      <div
        ref={viewportRef}
        className="strata-rail-viewport"
        data-pinned={props.pinned || undefined}
        data-more-start={layout.scrollX > 1 || undefined}
        data-more-end={layout.contentWidth - layout.scrollX - width > 1 || undefined}
        onTransitionEnd={(event) => {
          if (event.propertyName === '--strata-tilt') setEasedTo(position);
        }}
        style={{ '--vanish-x': `${vanishX}px` } as CSSProperties}
      >
        {width > 0 &&
          [...levels].reverse().map((level) => {
            const index = levels.indexOf(level);
            const isActive = level === activeLevel;
            const periods = periodsAt(tree, level);
            const peak = peaks.get(level) ?? 0;
            return (
              <div
                key={level}
                className="strata-rail-row"
                data-level={level}
                data-active={isActive}
                data-flat={(atRest && position === index) || undefined}
                style={
                  {
                    '--strata-w': weights[index]!.toFixed(4),
                    // Rows above the active one tilt one way, rows below the other.
                    '--strata-tilt': (index - position).toFixed(4),
                  } as CSSProperties
                }
              >
                {periods.map((period, at) => {
                  const left = dayToX(period.startDay, tree, layout);
                  const right = dayToX(period.spanEndDay + 1, tree, layout);
                  const isSelected = period.id === selected.id;
                  // Blocks far outside the viewport are not drawn, except the one that holds focus.
                  if (!isSelected && (right < -240 || left > width + 240)) return null;
                  const blockWidth = right - left;
                  const summary = summaries.get(period.id);
                  const status = summaries.statusOf(period);
                  const year = railYear(period, periods[at - 1] ?? null);
                  const done = (period.endDay + 1 - period.startDay) / (period.spanEndDay + 1 - period.startDay);
                  const state = isSelected ? 'selected' : lineage.has(period.id) ? 'lineage' : 'idle';
                  return (
                    <button
                      key={period.id}
                      type="button"
                      className="strata-block"
                      data-period={period.id}
                      data-state={state}
                      data-size={sizeOf(blockWidth)}
                      data-edge={at === 0 ? (periods.length === 1 ? 'both' : 'start') : at === periods.length - 1 ? 'end' : undefined}
                      data-major={(at > 0 && period.parentId !== periods[at - 1]!.parentId) || undefined}
                      data-status={status}
                      data-partial={period.partial || undefined}
                      style={
                        {
                          left: `${left.toFixed(2)}px`,
                          width: `${blockWidth.toFixed(2)}px`,
                          // Keeps the label on screen while the block's start is scrolled out of view.
                          '--lead': `${clamp(-left, 0, Math.max(blockWidth - 96, 0)).toFixed(1)}px`,
                          '--done': done.toFixed(4),
                          '--volume': peak > 0 && summary?.activity ? (summary.activity / peak).toFixed(3) : 0,
                        } as CSSProperties
                      }
                      tabIndex={isSelected ? 0 : -1}
                      aria-current={isSelected ? 'true' : undefined}
                      aria-label={`${labels.levels[level]}: ${formatPeriod(period, format)}${period.partial ? ', in progress' : ''}${status === 'loading' ? ', loading' : status === 'empty' ? ', nothing recorded' : status === 'failed' ? ', could not be loaded' : ''}`}
                      onClick={() => props.onSelect(period)}
                    >
                      <span className="strata-block-label" aria-hidden="true">
                        {formatPeriodShort(period, format)}
                        {year ? <span className="strata-block-year"> {year}</span> : null}
                      </span>
                      {isActive && summary?.headline ? (
                        <span className="strata-block-note" aria-hidden="true">
                          {summary.headline}
                        </span>
                      ) : null}
                      <span className="strata-block-volume" aria-hidden="true" />
                    </button>
                  );
                })}
                {/* One line, on the row being read. Rows behind it show the same day as the edge of their hatching. */}
                {showToday && index === Math.round(position) ? (
                  <span className="strata-today" style={{ left: `${todayX.toFixed(2)}px` }} aria-hidden="true">
                    <span>Today</span>
                  </span>
                ) : null}
              </div>
            );
          })}
      </div>
    </div>
  );
}
