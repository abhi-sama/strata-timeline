import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useRef,
} from 'react';
import type { Summaries } from '../hooks';
import { clamp } from '../lib/dates';
import { formatPeriod, formatPeriodShort, formatPeriodTitle, periodYear } from '../lib/format';
import type { HierarchyLevel, Period, PeriodTree } from '../lib/periods';
import { periodsAt } from '../lib/periods';
import type { TimelineLabels } from '../types';
import type { RowGeometry } from './CardRow';
import { type ZoomGestureHandlers, useZoomGestures } from './gestures';

interface TimelineProps extends ZoomGestureHandlers {
  tree: PeriodTree;
  level: HierarchyLevel;
  /** The cards on screen: `first` and `count` are the window. */
  geometry: RowGeometry;
  /** The fewest and the most cards the window may hold at this level. */
  limits: { min: number; max: number };
  width: number;
  selected: Period;
  summaries: Summaries;
  labels: TimelineLabels;
  locale: string | undefined;
  onSelect(period: Period): void;
  onStepPeriod(step: -1 | 1 | 'first' | 'last'): void;
  /** The window was moved or resized. Values are fractional while a drag is under way. */
  onWindowChange(first: number, count: number): void;
  /** The drag ended: settle on whole cards. */
  onWindowRelease(): void;
  /** Moves or resizes the window by whole cards, from the keyboard. */
  onWindowStep(first: number, count: number): void;
}

type Part = 'window' | 'start' | 'end';

/**
 * The whole range as one line: a dot and a label for each period of the level
 * on screen, and a window over the periods whose cards are showing. Dragging
 * the window pans the cards; its two handles change how many cards show.
 */
export function Timeline(props: TimelineProps) {
  const { tree, level, geometry, limits, width, selected, summaries, labels, locale } = props;
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ part: Part; originX: number; first: number; count: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useZoomGestures(trackRef, props, { drag: false });

  const periods = periodsAt(tree, level);
  const total = periods.length;
  const format = { locale };
  const inner = Math.max(width - geometry.pad * 2, 1);
  const step = inner / Math.max(total, 1);
  const { first, count } = geometry;
  const unit = (many: number) => (many === 1 ? labels.levels[level] : labels.levelsPlural[level]).toLowerCase();

  /** The window after moving `part` by `delta` cards from where the drag began. */
  const adjust = (part: Part, from: { first: number; count: number }, delta: number) => {
    if (part === 'window') return { first: clamp(from.first + delta, 0, total - from.count), count: from.count };
    if (part === 'end') {
      return { first: from.first, count: clamp(from.count + delta, limits.min, Math.min(limits.max, total - from.first)) };
    }
    const end = from.first + from.count;
    const next = clamp(from.count - delta, limits.min, Math.min(limits.max, end));
    return { first: end - next, count: next };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement;
    const handle = target.closest<HTMLElement>('[data-part]');
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const at = (x - geometry.pad) / step;
    const part: Part | null = handle ? (handle.dataset.part as Part) : at >= first && at <= first + count ? 'window' : null;
    if (!part) return;
    props.onGestureStart();
    suppressClick.current = false;
    drag.current = { part, originX: event.clientX, first, count, moved: false };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (!active) return;
    const deltaX = event.clientX - active.originX;
    if (!active.moved) {
      // A small movement is still a click on the dot under the pointer.
      if (Math.abs(deltaX) < 4) return;
      active.moved = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = active.part;
    }
    const next = adjust(active.part, active, deltaX / step);
    props.onWindowChange(next.first, next.count);
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    drag.current = null;
    if (!active?.moved) return;
    delete event.currentTarget.dataset.dragging;
    props.onWindowRelease();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const target = event.target as HTMLElement;
    const part = target.dataset.part as Part | undefined;
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowUp';
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowDown';
    if (part) {
      const whole = { first: Math.round(first), count: Math.round(count) };
      let next: { first: number; count: number } | null = null;
      if (forward || back) next = adjust(part, whole, forward ? 1 : -1);
      else if (event.key === 'Home') next = adjust(part, whole, -total);
      else if (event.key === 'End') next = adjust(part, whole, total);
      else if (part === 'window' && event.key === 'PageUp') next = adjust(part, whole, -whole.count);
      else if (part === 'window' && event.key === 'PageDown') next = adjust(part, whole, whole.count);
      if (!next) return;
      event.preventDefault();
      props.onWindowStep(next.first, next.count);
      return;
    }
    if (!target.matches('.strata-dot')) return;
    if (forward) props.onStepPeriod(1);
    else if (back) props.onStepPeriod(-1);
    else if (event.key === 'Home') props.onStepPeriod('first');
    else if (event.key === 'End') props.onStepPeriod('last');
    else return;
    event.preventDefault();
    // Focus follows the selection along the line.
    requestAnimationFrame(() => trackRef.current?.querySelector<HTMLElement>('.strata-dot[aria-current="true"]')?.focus());
  };

  // As many labels as fit: every period, every other one, or every third.
  const every = step >= 42 ? 1 : step >= 24 ? 2 : 3;
  const firstShown = periods[clamp(Math.round(first), 0, total - 1)];
  const lastShown = periods[clamp(Math.round(first + count) - 1, 0, total - 1)];
  const windowText =
    firstShown && lastShown
      ? `${Math.round(count)} ${unit(Math.round(count))}, ${formatPeriodTitle(firstShown, format)}${
          firstShown === lastShown ? '' : ` to ${formatPeriodTitle(lastShown, format)}`
        }`
      : '';
  const resizable = limits.max > limits.min;

  return (
    <nav className="strata-timeline" aria-label="Timeline">
      <div
        ref={trackRef}
        className="strata-timeline-track"
        data-dense={every > 1 || undefined}
        style={{ '--step': `${step.toFixed(3)}px` } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(event) => {
          if (!suppressClick.current) return;
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        onKeyDown={onKeyDown}
      >
        {width > 0 ? (
          <>
            <span
              className="strata-timeline-line"
              aria-hidden="true"
              style={{ left: geometry.pad + step / 2, width: Math.max(inner - step, 0) }}
            />
            <div
              className="strata-window"
              style={{ left: geometry.pad + first * step, width: count * step }}
            >
              <button
                type="button"
                className="strata-window-body"
                data-part="window"
                aria-label={`Visible ${unit(2)}: ${windowText}. Arrow keys move the window.`}
              />
              {resizable ? (
                <>
                  <span
                    className="strata-window-handle"
                    data-part="start"
                    data-edge="start"
                    role="slider"
                    tabIndex={0}
                    aria-label="Window start"
                    aria-valuemin={limits.min}
                    aria-valuemax={limits.max}
                    aria-valuenow={Math.round(count)}
                    aria-valuetext={windowText}
                  />
                  <span
                    className="strata-window-handle"
                    data-part="end"
                    data-edge="end"
                    role="slider"
                    tabIndex={0}
                    aria-label="Window end"
                    aria-valuemin={limits.min}
                    aria-valuemax={limits.max}
                    aria-valuenow={Math.round(count)}
                    aria-valuetext={windowText}
                  />
                </>
              ) : null}
            </div>
            <ol className="strata-dots">
              {periods.map((period, index) => {
                const isSelected = period.id === selected.id;
                const status = summaries.statusOf(period);
                const inWindow = index + 0.5 > first && index + 0.5 < first + count;
                const year = periodYear(period);
                const previousYear = index > 0 ? periodYear(periods[index - 1]!) : null;
                const labelled = index % every === 0 || isSelected;
                // The year is written once, where it starts.
                const showYear = year !== null && year !== previousYear;
                return (
                  <li key={period.id} style={{ left: geometry.pad + index * step }}>
                    <button
                      type="button"
                      className="strata-dot"
                      data-period={period.id}
                      data-status={status}
                      data-in-window={inWindow || undefined}
                      data-partial={period.partial || undefined}
                      tabIndex={isSelected ? 0 : -1}
                      aria-current={isSelected ? 'true' : undefined}
                      aria-label={`${labels.levels[level]}: ${formatPeriod(period, format)}${period.partial ? ', in progress' : ''}${status === 'loading' ? ', loading' : status === 'empty' ? ', nothing recorded' : status === 'failed' ? ', could not be loaded' : ''}`}
                      onClick={() => props.onSelect(period)}
                    >
                      <span className="strata-dot-mark" aria-hidden="true" />
                      {labelled ? (
                        <span className="strata-dot-label" aria-hidden="true">
                          {formatPeriodShort(period, format)}
                          {showYear ? <span className="strata-dot-year">{year}</span> : null}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        ) : null}
      </div>
    </nav>
  );
}
