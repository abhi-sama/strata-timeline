import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/source-serif-4/opsz.css';
import './strata-timeline.css';

import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Brush } from './components/Brush';
import { CardRow, type RowGeometry } from './components/CardRow';
import { LevelSwitch, OptionsMenu, RangeControl, ZoomControl } from './components/Controls';
import { DetailPanel } from './components/DetailPanel';
import { Timeline } from './components/Timeline';
import {
  DEFAULT_OPTIONS,
  useElementWidth,
  usePrefersReducedMotion,
  useStableCallback,
  useStoredOptions,
  useSummaries,
} from './hooks';
import { type IsoDate, civilFromDay, clamp, dayToIso, isoToDay, monthIndex, monthStartDay, todayIso } from './lib/dates';
import { formatPeriod } from './lib/format';
import {
  type HierarchyLevel,
  type Period,
  type PeriodLevel,
  type RangeValue,
  anchorDay,
  buildPeriodTree,
  periodAt,
  periodsAt,
} from './lib/periods';
import {
  CARD_GAP,
  type CardView,
  type ZoomStop,
  dayOfIndex,
  hierarchyLevels,
  keepDayInView,
  layoutRow,
  openingView,
  panRow,
  positionOf,
  resolveView,
  revealPeriod,
  rowPadding,
  settleView,
  showsDay,
  stopOfLevel,
  viewAtPosition,
  viewOnStop,
  zoomRow,
  zoomStops,
} from './lib/zoom';
import { defaultPanels } from './panels';
import type {
  SummaryLoader,
  TimelineLabels,
  TimelineOptions,
  TimelinePanel,
  TimelineSource,
  TimelineTokens,
} from './types';

export interface StrataTimelineProps {
  /** Asks the host for the summaries of the periods in the range. */
  onRequestSummaries: SummaryLoader;
  /** The reader's current date. Defaults to the device's local date. */
  today?: IsoDate;
  /** The earliest date a custom range may start. Defaults to 24 months of history. */
  minDate?: IsoDate;
  /** The range shown first. Defaults to one year. */
  defaultRange?: RangeValue;
  onRangeChange?(range: RangeValue): void;
  onSelect?(period: Period): void;
  /** Starting values for the reader's options. */
  defaultOptions?: Partial<TimelineOptions>;
  /** localStorage key for the reader's options. Pass null to keep nothing. */
  storageKey?: string | null;
  /** Sources the reader can switch between, shown in the options. */
  sources?: TimelineSource[];
  sourceId?: string;
  onSourceChange?(id: string): void;
  /**
   * The panels of the selected period's detail, in order. Defaults to
   * `defaultPanels`; pass your own list to reorder, leave out or add to them.
   */
  panels?: TimelinePanel[];
  /** Colour and type tokens, for a palette other than the default. */
  tokens?: TimelineTokens;
  labels?: Partial<TimelineLabels>;
  locale?: string;
  className?: string;
}

const TOKEN_PROPERTIES: Record<keyof TimelineTokens, string> = {
  paper: '--strata-paper',
  paper2: '--strata-paper-2',
  surface: '--strata-surface',
  line: '--strata-line',
  lineStrong: '--strata-line-strong',
  ink: '--strata-ink',
  ink2: '--strata-ink-2',
  ink3: '--strata-ink-3',
  accent: '--strata-accent',
  accentInk: '--strata-accent-ink',
  onAccent: '--strata-on-accent',
  accentWash: '--strata-accent-wash',
  accentLine: '--strata-accent-line',
  positive: '--strata-positive',
  mixed: '--strata-mixed',
  negative: '--strata-negative',
  font: '--strata-font',
  fontDisplay: '--strata-font-display',
};

const DEFAULT_LABELS: TimelineLabels = {
  levels: { month: 'Month', quarter: 'Quarter', half: 'Half-year', year: 'Year', custom: 'Custom range' },
  levelsPlural: { month: 'Months', quarter: 'Quarters', half: 'Half-years', year: 'Years' },
  tones: { positive: 'Positive', mixed: 'Mixed', negative: 'Negative' },
};

const DEFAULT_RANGE: RangeValue = { kind: 'preset', preset: '1y' };

/** How long the row takes to travel to a view it was sent to. */
const GLIDE_MS = 340;

interface State {
  range: RangeValue;
  /** Where the row is. Null means the opening view for the current range and width. */
  view: CardView | null;
  /** The reader's place in time. Null means the most recent period. */
  focusDay: number | null;
  /** The level the reader pinned. Null is Auto: zoom decides the level. */
  pin: HierarchyLevel | null;
}

type Action =
  | { type: 'range'; range: RangeValue }
  | { type: 'view'; view: CardView }
  | { type: 'focus'; day: number }
  | { type: 'pin'; pin: HierarchyLevel | null }
  | { type: 'reopen' };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'range':
      return { ...state, range: action.range, view: null, focusDay: null };
    case 'pin':
      return { ...state, pin: action.pin };
    case 'view':
      return { ...state, view: action.view };
    case 'focus':
      return { ...state, focusDay: action.day };
    case 'reopen':
      return { ...state, view: null };
  }
}

/**
 * A full-viewport timeline of period summaries. Months roll up into quarters,
 * half-years and years. The periods of one level sit side by side as cards;
 * zooming out fits more of them and then swaps them for the level above,
 * unless the reader pins a level. A line along the bottom shows the whole
 * range and which part of it the cards are showing.
 */
export function StrataTimeline({
  onRequestSummaries,
  today: todayProp,
  minDate: minDateProp,
  defaultRange = DEFAULT_RANGE,
  onRangeChange,
  onSelect,
  defaultOptions,
  storageKey = 'strata-timeline',
  sources,
  sourceId,
  onSourceChange,
  panels = defaultPanels,
  tokens,
  labels: labelsProp,
  locale,
  className,
}: StrataTimelineProps) {
  const [deviceToday] = useState(() => todayIso());
  const today = todayProp ?? deviceToday;
  const todayDay = isoToDay(today);
  const labels = useMemo<TimelineLabels>(
    () => ({
      levels: { ...DEFAULT_LABELS.levels, ...labelsProp?.levels },
      levelsPlural: { ...DEFAULT_LABELS.levelsPlural, ...labelsProp?.levelsPlural },
      tones: { ...DEFAULT_LABELS.tones, ...labelsProp?.tones },
    }),
    [labelsProp],
  );

  const [options, setOptions] = useStoredOptions(storageKey, { ...DEFAULT_OPTIONS, ...defaultOptions });
  const reducedMotion = usePrefersReducedMotion();
  const [state, dispatch] = useReducer(reducer, { range: defaultRange, view: null, focusDay: null, pin: null });
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const width = useElementWidth(root);

  const tree = useMemo(
    () =>
      buildPeriodTree(state.range, {
        today,
        alignment: options.alignment,
        includeCurrentMonth: options.includeCurrentMonth,
      }),
    [state.range, today, options.alignment, options.includeCurrentMonth],
  );
  const levels = useMemo(() => hierarchyLevels(tree), [tree]);
  const summaries = useSummaries(tree, onRequestSummaries, sourceId);

  const hasHierarchy = levels.length > 0;
  // A pin only holds while the range has that level; otherwise zoom decides, as in Auto.
  const pin = state.pin && levels.includes(state.pin) ? state.pin : null;
  const stops = useMemo(
    () => (hasHierarchy && width > 0 ? zoomStops(tree, levels, width, pin) : []),
    [hasHierarchy, tree, levels, width, pin],
  );
  const view =
    stops.length > 0
      ? resolveView(stops, state.view ?? openingView(tree, levels, options.openingLevel, width, pin))
      : null;
  const layout = view ? layoutRow(view, tree, stops, width) : null;
  const opening = pin ?? options.openingLevel;
  const fallbackLevel: PeriodLevel = hasHierarchy
    ? levels.includes(opening)
      ? opening
      : levels[levels.length - 1]!
    : 'custom';
  const activeLevel: PeriodLevel = layout ? layout.level : fallbackLevel;
  const focusDay = state.focusDay ?? tree.endDay;
  const selected = periodAt(tree, activeLevel, focusDay)!;
  const position = view ? positionOf(stops, view) : 0;

  // Gestures and animation frames arrive between renders, so they read and write the view here.
  const live = useRef<CardView | null>(view);
  const liveStops = useRef<ZoomStop[]>(stops);
  useLayoutEffect(() => {
    live.current = view;
    liveStops.current = stops;
  });
  const motion = useRef<number | null>(null);
  /** The view a glide is on its way to, so a second step continues from there and not from mid-air. */
  const heading = useRef<CardView | null>(null);
  /** Set while a key press is handled: the keyboard is used in quick succession, so it does not wait for travel. */
  const instant = useRef(false);
  const stopMotion = () => {
    if (motion.current !== null) cancelAnimationFrame(motion.current);
    motion.current = null;
    heading.current = null;
  };
  useEffect(() => stopMotion, []);

  const setView = (next: CardView) => {
    live.current = next;
    dispatch({ type: 'view', view: next });
  };

  /**
   * Moves the row to a resting view, travelling there unless the reader
   * prefers reduced motion. `through` is the list of stops the travel is
   * measured in, when it is not the one on screen.
   */
  const glideTo = (target: CardView, through: ZoomStop[] = liveStops.current) => {
    stopMotion();
    liveStops.current = through;
    const from = live.current ? resolveView(through, live.current) : null;
    const start = from ? positionOf(through, from) : 0;
    const end = positionOf(through, target);
    if (!from || reducedMotion || instant.current || (start === end && from.edge === target.edge)) {
      setView(target);
      return;
    }
    heading.current = target;
    const started = performance.now();
    const frame = (now: number) => {
      const t = Math.min((now - started) / GLIDE_MS, 1);
      const eased = 1 - (1 - t) ** 4;
      if (t < 1) {
        setView(viewAtPosition(through, start + (end - start) * eased, from.edge + (target.edge - from.edge) * eased));
        motion.current = requestAnimationFrame(frame);
      } else {
        motion.current = null;
        heading.current = null;
        setView(target);
      }
    };
    motion.current = requestAnimationFrame(frame);
  };

  const pan = (deltaX: number) => {
    const current = live.current;
    if (current) setView(panRow(current, layoutRow(current, tree, stops, width), deltaX, tree));
  };

  /**
   * Zooms about the pointer. A selected period that is on screen stays on
   * screen, so zooming out and back in returns to it and not to wherever the
   * pointer happened to be.
   */
  const zoomBy = (steps: number, anchorX: number) => {
    const current = live.current;
    if (!current) return;
    const next = zoomRow(current, positionOf(stops, current) + steps, anchorX, tree, stops, width);
    setView(showsDay(current, focusDay, tree, stops, width) ? keepDayInView(next, focusDay, tree, stops, width) : next);
  };

  /** A gesture ended: come to rest on whole cards, carrying on a little in the direction of a flick. */
  const release = (velocity: number) => {
    const current = live.current;
    if (!current) return;
    const carried =
      Math.abs(velocity) > 0.08 && !reducedMotion
        ? panRow(current, layoutRow(current, tree, stops, width), velocity * 220, tree)
        : current;
    glideTo(settleView(carried, tree, stops, width));
  };

  /** Runs a keyboard action without travel. */
  const fromKeys = (action: () => void) => {
    instant.current = true;
    try {
      action();
    } finally {
      instant.current = false;
    }
  };

  /** Selects a period and brings it into view. `pinTo` is the level mode to end up in. */
  const goTo = (period: Period, pinTo: HierarchyLevel | null) => {
    const base = heading.current ?? live.current;
    stopMotion();
    // Keep the reader's day when the period contains it, so stepping back down returns to the same place.
    const keepsPlace = focusDay >= period.startDay && focusDay <= period.spanEndDay;
    const day = keepsPlace ? focusDay : anchorDay(period);
    dispatch({ type: 'focus', day });
    if (pinTo !== pin) dispatch({ type: 'pin', pin: pinTo });
    onSelect?.(period);
    if (!base || period.level === 'custom') return;
    const through = pinTo === pin ? stops : zoomStops(tree, levels, width, pinTo);
    const from = resolveView(through, base);
    const at = positionOf(through, from);
    const index = stopOfLevel(through, period.level, at) ?? Math.round(at);
    const onStop = viewOnStop(from, through[index]!, day, tree, through, width);
    glideTo(revealPeriod(onStop, period, tree, through, width), through);
  };

  /** While a level is pinned, choosing a period at another level moves the pin there. */
  const selectPeriod = useStableCallback((period: Period) => {
    goTo(period, pin !== null && period.level !== 'custom' ? period.level : null);
  });

  /** Level mode: Auto hands the level back to zoom; a level pins it. */
  const setLevelMode = (mode: HierarchyLevel | 'auto') => {
    if (mode !== 'auto') {
      const period = periodAt(tree, mode, focusDay);
      if (period) goTo(period, mode);
      return;
    }
    if (pin === null) return;
    // Auto keeps the level on screen; only the number of cards may have to change.
    goTo(selected, null);
  };

  const levelInHand = (): PeriodLevel => heading.current?.level ?? selected.level;

  const stepPeriod = (step: -1 | 1 | 'first' | 'last') => {
    const level = levelInHand();
    const from = periodAt(tree, level, focusDay) ?? selected;
    const siblings = periodsAt(tree, level);
    const at = siblings.findIndex((period) => period.id === from.id);
    const target =
      step === 'first' ? siblings[0] : step === 'last' ? siblings[siblings.length - 1] : siblings[at + step];
    if (target && target.id !== from.id) selectPeriod(target);
  };

  const stepLevel = (step: -1 | 1) => {
    const level = levelInHand();
    if (level === 'custom') return;
    const target = levels[levels.indexOf(level) + step];
    const period = target ? periodAt(tree, target, focusDay) : null;
    if (period) selectPeriod(period);
  };

  /** Moves the zoom to a stop, keeping the selected period where it is when it is on screen. */
  const zoomTo = (index: number) => {
    const base = heading.current ?? live.current;
    const stop = stops[clamp(index, 0, stops.length - 1)];
    if (!base || !stop) return;
    glideTo(viewOnStop(base, stop, focusDay, tree, stops, width));
  };

  const zoomStep = (direction: 'in' | 'out') => {
    const base = heading.current ?? live.current;
    if (base) zoomTo(Math.round(positionOf(stops, base)) + (direction === 'in' ? -1 : 1));
  };

  /** Shows the cards before or after the ones on screen. */
  const page = (direction: -1 | 1) => {
    const base = heading.current ?? live.current;
    if (!base) return;
    const now = layoutRow(base, tree, stops, width);
    const count = Math.round(now.count);
    const first = clamp(Math.round(now.first) + direction * count, 0, Math.max(now.total - count, 0));
    glideTo({ ...settleView(base, tree, stops, width), edge: dayOfIndex(tree, now.level, first) });
  };

  /** The window on the timeline was dragged: follow it, cards and all. */
  const moveWindow = (first: number, count: number) => {
    if (!layout) return;
    setView({ level: layout.level, count, nudge: 0, edge: dayOfIndex(tree, layout.level, first) });
  };

  const stepWindow = (first: number, count: number) => {
    if (!layout) return;
    stopMotion();
    setView({ level: layout.level, count, nudge: 0, edge: dayOfIndex(tree, layout.level, first) });
  };

  const changeRange = (range: RangeValue) => {
    stopMotion();
    dispatch({ type: 'range', range });
    onRangeChange?.(range);
  };

  const changeOptions = (patch: Partial<TimelineOptions>) => {
    setOptions(patch);
    if (patch.openingLevel) {
      stopMotion();
      dispatch({ type: 'reopen' });
    }
  };

  const pad = rowPadding(width);
  const style = useMemo(() => {
    const properties: Record<string, string> = { '--pad': `${pad}px` };
    for (const [name, value] of Object.entries(tokens ?? {})) {
      if (value) properties[TOKEN_PROPERTIES[name as keyof TimelineTokens]] = value;
    }
    return properties as CSSProperties;
  }, [tokens, pad]);
  const minDate =
    minDateProp ??
    dayToIso(monthStartDay(monthIndex(civilFromDay(todayDay).year, civilFromDay(todayDay).month) - 23));

  // A custom range is one period, so its card has the row to itself.
  const geometry: RowGeometry = layout ?? {
    pad,
    slot: Math.max(width - pad * 2, 1) + CARD_GAP,
    cardWidth: Math.max(width - pad * 2, 1),
    first: 0,
    count: 1,
    total: 1,
  };
  const levelCounts = stops.filter((stop) => stop.level === activeLevel).map((stop) => stop.count);
  const windowLimits =
    levelCounts.length > 0 ? { min: Math.min(...levelCounts), max: Math.max(...levelCounts) } : { min: 1, max: 1 };
  const shownCount = layout ? Math.round(layout.count) : 1;
  const zoomText =
    layout && activeLevel !== 'custom'
      ? `${shownCount} ${(shownCount === 1 ? labels.levels[activeLevel] : labels.levelsPlural[activeLevel]).toLowerCase()}`
      : '';

  const classes = ['strata', className].filter(Boolean).join(' ');

  return (
    <div ref={setRoot} className={classes} style={style} data-theme={options.theme} data-density={options.density}>
      <div className="strata-toolbar" role="toolbar" aria-label="Timeline controls">
        <RangeControl
          range={state.range}
          today={today}
          minDate={minDate}
          locale={locale}
          container={root}
          onChange={changeRange}
        />
        <LevelSwitch
          levels={levels}
          active={activeLevel === 'custom' ? null : activeLevel}
          pinned={pin}
          labels={labels}
          onChange={setLevelMode}
        />
        <div className="strata-toolbar-end">
          <ZoomControl
            position={position}
            last={stops.length - 1}
            valueText={zoomText}
            onStep={zoomStep}
            onChange={zoomTo}
          />
          <OptionsMenu
            options={options}
            labels={labels}
            sources={sources}
            sourceId={sourceId}
            container={root}
            onChange={changeOptions}
            onSourceChange={(id) => onSourceChange?.(id)}
          />
        </div>
      </div>

      <div
        className="strata-main"
        data-detail={options.showDetail ? 'open' : 'closed'}
        style={{ '--active-card-width': `${geometry.cardWidth}px` } as CSSProperties}
      >
        <CardRow
          tree={tree}
          level={activeLevel}
          geometry={geometry}
          edge={view?.edge ?? tree.startDay}
          width={width}
          selected={selected}
          summaries={summaries}
          showMeasures={options.showMeasures}
          showFullCardSummaries={options.showFullCardSummaries ?? false}
          reducedMotion={reducedMotion}
          labels={labels}
          locale={locale}
          onGestureStart={stopMotion}
          onPan={pan}
          onZoom={zoomBy}
          onRelease={release}
          onSelect={selectPeriod}
          onPage={page}
          onStepPeriod={(step) => fromKeys(() => stepPeriod(step))}
          onStepLevel={(step) => fromKeys(() => stepLevel(step))}
          onZoomStep={(direction) => fromKeys(() => zoomStep(direction))}
        />
        <DetailPanel
          tree={tree}
          period={selected}
          summaries={summaries}
          panels={panels}
          labels={labels}
          locale={locale}
          showMeasures={options.showMeasures}
          open={options.showDetail}
          onToggle={(showDetail) => changeOptions({ showDetail })}
          onSelect={selectPeriod}
        />
      </div>

      {layout && selected.level !== 'custom' ? (
        <Timeline
          tree={tree}
          level={layout.level}
          geometry={geometry}
          limits={windowLimits}
          width={width}
          selected={selected}
          summaries={summaries}
          labels={labels}
          locale={locale}
          onGestureStart={stopMotion}
          onPan={pan}
          onZoom={zoomBy}
          onRelease={release}
          onSelect={selectPeriod}
          onStepPeriod={(step) => fromKeys(() => stepPeriod(step))}
          onWindowChange={moveWindow}
          onWindowRelease={() => release(0)}
          onWindowStep={stepWindow}
        />
      ) : null}
      {state.range.kind === 'custom' ? (
        <Brush
          minDay={isoToDay(minDate)}
          maxDay={todayDay}
          startDay={selected.startDay}
          endDay={selected.endDay}
          width={width}
          pad={pad}
          locale={locale}
          onCommit={(start, end) => changeRange({ kind: 'custom', start: dayToIso(start), end: dayToIso(end) })}
        />
      ) : null}

      <p className="strata-sr-only" role="status">
        {labels.levels[selected.level]}: {formatPeriod(selected, { locale })}
      </p>
    </div>
  );
}
