import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { civilFromDay, clamp, monthIndex, monthStartDay } from '../lib/dates';
import { formatDay, formatDayRange, monthNames } from '../lib/format';

interface BrushProps {
  /** First and last day that can be chosen. */
  minDay: number;
  maxDay: number;
  startDay: number;
  endDay: number;
  width: number;
  /** Space kept clear at both ends, the same as beside the cards. */
  pad: number;
  locale: string | undefined;
  /** Called when a drag settles or keyboard changes pause. */
  onCommit(startDay: number, endDay: number): void;
}

type Part = 'start' | 'end' | 'window';
interface Span {
  start: number;
  end: number;
}

function adjust(part: Part, from: Span, delta: number, minDay: number, maxDay: number): Span {
  if (part === 'start') return { start: clamp(from.start + delta, minDay, from.end), end: from.end };
  if (part === 'end') return { start: from.start, end: clamp(from.end + delta, from.start, maxDay) };
  const shift = clamp(delta, minDay - from.start, maxDay - from.end);
  return { start: from.start + shift, end: from.end + shift };
}

/** The timeline for a custom range: a window over the available history that can be dragged or resized. */
export function Brush({ minDay, maxDay, startDay, endDay, width, pad, locale, onCommit }: BrushProps) {
  const [draft, setDraft] = useState<Span | null>(null);
  const drag = useRef<{ part: Part; originX: number; from: Span } | null>(null);
  const timer = useRef<number | null>(null);
  const span = draft ?? { start: startDay, end: endDay };

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const totalDays = maxDay - minDay + 1;
  const scale = Math.max(width - pad * 2, 1) / totalDays;
  const x = (day: number) => pad + (day - minDay) * scale;
  const format = { locale };

  const commit = (next: Span) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setDraft(null);
    if (next.start !== startDay || next.end !== endDay) onCommit(next.start, next.end);
  };

  // Each grip names the part it moves in `data-part`, so all three share these handlers.
  const partOf = (element: HTMLElement) => element.dataset.part as Part;

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { part: partOf(event.currentTarget), originX: event.clientX, from: span };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const active = drag.current;
    if (!active) return;
    const delta = Math.round((event.clientX - active.originX) / scale);
    setDraft(adjust(active.part, active.from, delta, minDay, maxDay));
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    if (draft) commit(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.shiftKey ? 7 : 1;
    let delta: number;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') delta = -step;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') delta = step;
    else if (event.key === 'PageDown') delta = -30;
    else if (event.key === 'PageUp') delta = 30;
    else if (event.key === 'Home') delta = -totalDays;
    else if (event.key === 'End') delta = totalDays;
    else return;
    event.preventDefault();
    const next = adjust(partOf(event.currentTarget), span, delta, minDay, maxDay);
    setDraft(next);
    // Ask for the new range once the keys go quiet, not on every press.
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commit(next), 450);
  };
  const onBlur = () => {
    if (draft && !drag.current) commit(draft);
  };

  // Month graduations along the history, with as many labels as fit.
  const short = monthNames(locale, 'short');
  const first = civilFromDay(minDay);
  const last = civilFromDay(maxDay);
  const monthWidth = scale * 30.4;
  const every = monthWidth >= 38 ? 1 : monthWidth >= 14 ? 3 : 12;
  const ticks: { key: number; left: number; label: string | null; major: boolean }[] = [];
  for (let index = monthIndex(first.year, first.month); index <= monthIndex(last.year, last.month); index += 1) {
    const month = index % 12;
    const year = Math.floor(index / 12);
    const labelled = month % every === 0;
    ticks.push({
      key: index,
      left: x(Math.max(monthStartDay(index), minDay)),
      // January carries the year alone, so it never runs into the next label.
      label: labelled ? (month === 0 ? String(year) : short[month]!) : null,
      major: month === 0,
    });
  }

  const left = x(span.start);
  const right = x(span.end + 1);
  const days = span.end - span.start + 1;

  return (
    <div className="strata-timeline" role="group" aria-label="Custom range">
      <div className="strata-brush">
        {width > 0 ? (
          <>
            <div className="strata-brush-track" style={{ left: x(minDay), width: totalDays * scale }}>
              {ticks.map((tick) => (
                <span
                  key={tick.key}
                  className="strata-brush-tick"
                  data-major={tick.major || undefined}
                  style={{ left: tick.left - x(minDay) }}
                >
                  {tick.label ? <span className="strata-brush-tick-label">{tick.label}</span> : null}
                </span>
              ))}
            </div>
            <p
              className="strata-brush-readout"
              aria-hidden="true"
              style={{ left: clamp((left + right) / 2, Math.min(110, width / 2), Math.max(width - 110, width / 2)) }}
            >
              {formatDayRange(span.start, span.end, format)}
              <span className="strata-brush-days">
                {days} {days === 1 ? 'day' : 'days'}
              </span>
            </p>
            <div
              className="strata-brush-window"
              data-moving={draft ? true : undefined}
              style={{ left, width: Math.max(right - left, 2) } as CSSProperties}
            >
              <button
                type="button"
                className="strata-brush-body"
                aria-label={`Move range, ${formatDayRange(span.start, span.end, format)}`}
                data-part="window"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={onKeyDown}
                onBlur={onBlur}
              />
              <div
                className="strata-brush-handle"
                data-edge="start"
                role="slider"
                tabIndex={0}
                aria-label="Range start"
                aria-valuemin={minDay}
                aria-valuemax={span.end}
                aria-valuenow={span.start}
                aria-valuetext={formatDay(span.start, format)}
                data-part="start"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={onKeyDown}
                onBlur={onBlur}
              />
              <div
                className="strata-brush-handle"
                data-edge="end"
                role="slider"
                tabIndex={0}
                aria-label="Range end"
                aria-valuemin={span.start}
                aria-valuemax={maxDay}
                aria-valuenow={span.end}
                aria-valuetext={formatDay(span.end, format)}
                data-part="end"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={onKeyDown}
                onBlur={onBlur}
              />
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
