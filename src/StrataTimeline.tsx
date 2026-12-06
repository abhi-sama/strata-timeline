import '@fontsource-variable/archivo/standard.css';
import './strata-timeline.css';

import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Brush } from './components/Brush';
import { LevelSwitch, OptionsMenu, RangeControl, ZoomButtons } from './components/Controls';
import { Rail } from './components/Rail';
import { SummaryPanel } from './components/SummaryPanel';
import { DEFAULT_OPTIONS, useElementWidth, usePrefersReducedMotion, useStoredOptions, useSummaries } from './hooks';
import { type IsoDate, civilFromDay, clamp, dayToIso, isoToDay, monthIndex, monthStartDay, todayIso } from './lib/dates';
import { formatPeriod } from './lib/format';
import {
  type HierarchyLevel,
  type Period,
  type PeriodLevel,
  type RangeValue,
  ancestorsOf,
  anchorDay,
  buildPeriodTree,
  descendantsOf,
  periodAt,
  periodsAt,
} from './lib/periods';
import {
  type RailView,
  dayToX,
  fitScale,
  hierarchyLevels,
  layoutRail,
  levelForScale,
  openingView,
  panBy,
  resolveLevel,
  revealPeriod,
  scaleForLevel,
  scaleLimits,
  zoomAt,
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
  /** Asks the host for the summaries of the periods on screen. */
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
   * The panels of the summary area, in order. Defaults to `defaultPanels`;
   * pass your own list to reorder, leave out or add to them.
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
  font: '--strata-font',
};

const DEFAULT_LABELS: TimelineLabels = {
  levels: { month: 'Month', quarter: 'Quarter', half: 'Half-year', year: 'Year', custom: 'Custom range' },
  levelsPlural: { month: 'Months', quarter: 'Quarters', half: 'Half-years', year: 'Years' },
  sentimentLow: 'Negative',
  sentimentHigh: 'Positive',
};

const DEFAULT_RANGE: RangeValue = { kind: 'preset', preset: '1y' };

interface State {
  range: RangeValue;
  /** Where the rail is. Null means the opening view for the current range and width. */
  view: RailView | null;
  /** The reader's place in time. Null means the most recent period. */
  focusDay: number | null;
  /** The level the reader pinned. Null is Auto: zoom decides the level. */
  pin: HierarchyLevel | null;
  /** A level kept in place after returning to Auto, while the rail travels to a zoom that agrees with it. */
  hold: HierarchyLevel | null;
}

type Action =
  | { type: 'range'; range: RangeValue }
  | { type: 'view'; view: RailView }
  | { type: 'focus'; day: number }
  | { type: 'pin'; pin: HierarchyLevel | null; hold?: HierarchyLevel }
  | { type: 'release' }
  | { type: 'reopen' };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'range':
      return { ...state, range: action.range, view: null, focusDay: null, hold: null };
    case 'pin':
      return { ...state, pin: action.pin, hold: action.hold ?? null };
    case 'release':
      return state.hold ? { ...state, hold: null } : state;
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
 * half-years and years; the rail at the bottom pans and zooms, and zooming
 * changes the level the reader is looking at unless they pin one.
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
      ...DEFAULT_LABELS,
      ...labelsProp,
      levels: { ...DEFAULT_LABELS.levels, ...labelsProp?.levels },
      levelsPlural: { ...DEFAULT_LABELS.levelsPlural, ...labelsProp?.levelsPlural },
    }),
    [labelsProp],
  );

  const [options, setOptions] = useStoredOptions(storageKey, { ...DEFAULT_OPTIONS, ...defaultOptions });
  const reducedMotion = usePrefersReducedMotion();
  const [state, dispatch] = useReducer(reducer, { range: defaultRange, view: null, focusDay: null, pin: null, hold: null });
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const railAreaRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(railAreaRef);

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
  const lock = pin ?? (state.hold && levels.includes(state.hold) ? state.hold : null);
  const opening = pin ?? options.openingLevel;
  const view = hasHierarchy && width > 0 ? (state.view ?? openingView(tree, levels, opening, width)) : null;
  const fallbackLevel: PeriodLevel = hasHierarchy
    ? levels.includes(opening)
      ? opening
      : levels[levels.length - 1]!
    : 'custom';
  const activeLevel: PeriodLevel = view ? resolveLevel(view.scale, levels, lock) : fallbackLevel;
  const focusDay = state.focusDay ?? tree.endDay;
  const selected = periodAt(tree, activeLevel, focusDay)!;

  const lineage = useMemo(() => {
    const ids = new Set<string>();
    for (const period of ancestorsOf(tree, selected.id)) ids.add(period.id);
    for (const period of descendantsOf(tree, selected.id)) ids.add(period.id);
    return ids;
  }, [tree, selected.id]);

  // Gestures and animation frames arrive between renders, so they read and write the view here.
  const live = useRef<RailView | null>(view);
  useLayoutEffect(() => {
    live.current = view;
  });
  const motion = useRef<number | null>(null);
  /** Finishes a glide that has work to do on arrival, when something cuts it short. */
  const arrive = useRef<(() => void) | null>(null);
  /** The level a glide is on its way to, so a second key press continues from there and not from mid-air. */
  const heading = useRef<HierarchyLevel | null>(null);
  /** Set while a key press is handled: the keyboard is used in quick succession, so it does not wait for travel. */
  const instant = useRef(false);
  const stopMotion = () => {
    if (motion.current !== null) cancelAnimationFrame(motion.current);
    motion.current = null;
    heading.current = null;
    const finish = arrive.current;
    arrive.current = null;
    finish?.();
  };
  useEffect(() => stopMotion, []);

  const setView = (next: RailView) => {
    live.current = next;
    dispatch({ type: 'view', view: next });
  };

  const pan = (deltaX: number) => {
    if (live.current) setView(panBy(live.current, deltaX, tree, width));
  };

  const zoom = (factor: number, anchorX: number) => {
    const current = live.current;
    if (current) setView(zoomAt(current, current.scale * factor, anchorX, tree, width, levels, pin !== null));
  };

  /** Lets a flick carry the rail on, slowing to a stop. */
  const fling = (velocity: number) => {
    if (reducedMotion) return;
    stopMotion();
    let speed = velocity;
    let last = performance.now();
    const frame = (now: number) => {
      const current = live.current;
      if (!current) return;
      const elapsed = Math.min(now - last, 40);
      last = now;
      const next = panBy(current, speed * elapsed, tree, width);
      speed *= Math.exp(-elapsed / 300);
      const stalled = next.center === current.center;
      setView(next);
      motion.current = Math.abs(speed) > 0.02 && !stalled ? requestAnimationFrame(frame) : null;
    };
    motion.current = requestAnimationFrame(frame);
  };

  /**
   * Moves the rail to a view, travelling there unless the reader prefers
   * reduced motion. `onArrive` runs once the rail is at the target, however it gets there.
   * Returns whether the rail is travelling.
   */
  const glideTo = (target: RailView, onArrive?: () => void): boolean => {
    stopMotion();
    const from = live.current;
    if (!from || reducedMotion || instant.current) {
      setView(target);
      onArrive?.();
      return false;
    }
    if (onArrive) {
      arrive.current = () => {
        setView(target);
        onArrive();
      };
    }
    const started = performance.now();
    const logFrom = Math.log(from.scale);
    const logTo = Math.log(target.scale);
    const frame = (now: number) => {
      const t = Math.min((now - started) / 300, 1);
      const eased = 1 - (1 - t) ** 4;
      setView({
        scale: Math.exp(logFrom + (logTo - logFrom) * eased),
        center: from.center + (target.center - from.center) * eased,
      });
      if (t < 1) {
        motion.current = requestAnimationFrame(frame);
      } else {
        motion.current = null;
        heading.current = null;
        arrive.current = null;
        onArrive?.();
      }
    };
    motion.current = requestAnimationFrame(frame);
    return true;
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
    stopMotion();
    // Keep the reader's day when the period contains it, so stepping back down returns to the same place.
    const keepsPlace = focusDay >= period.startDay && focusDay <= period.spanEndDay;
    dispatch({ type: 'focus', day: keepsPlace ? focusDay : anchorDay(period) });
    if (pinTo !== pin) dispatch({ type: 'pin', pin: pinTo });
    onSelect?.(period);
    const current = live.current;
    if (!current || period.level === 'custom') return;
    const scale =
      period.level === activeLevel ? current.scale : scaleForLevel(period.level, levels, fitScale(tree, width));
    const layout = layoutRail(current, tree, width);
    const middle = (dayToX(period.startDay, tree, layout) + dayToX(period.spanEndDay + 1, tree, layout)) / 2;
    const zoomed = zoomAt(current, scale, clamp(middle, 0, width), tree, width, levels, pinTo !== null);
    const target = revealPeriod(zoomed, period, tree, width);
    if ((target.scale !== current.scale || target.center !== current.center) && glideTo(target)) {
      heading.current = period.level;
    }
  };

  /** While a level is pinned, choosing a period at another level moves the pin there. */
  const selectPeriod = (period: Period) => {
    goTo(period, pin !== null && period.level !== 'custom' ? period.level : null);
  };

  /** Level mode: Auto hands the level back to zoom; a level pins it. */
  const setLevelMode = (mode: HierarchyLevel | 'auto') => {
    if (mode !== 'auto') {
      const period = periodAt(tree, mode, focusDay);
      if (period) goTo(period, mode);
      return;
    }
    if (pin === null) return;
    stopMotion();
    const current = live.current;
    if (!current || levelForScale(current.scale, levels) === pin) {
      dispatch({ type: 'pin', pin: null });
      return;
    }
    // Auto at once, but stay on this level: hold it while the rail travels to a zoom at which Auto would choose it.
    dispatch({ type: 'pin', pin: null, hold: pin });
    const layout = layoutRail(current, tree, width);
    const middle = (dayToX(selected.startDay, tree, layout) + dayToX(selected.spanEndDay + 1, tree, layout)) / 2;
    const scale = scaleForLevel(pin, levels, fitScale(tree, width));
    glideTo(zoomAt(current, scale, clamp(middle, 0, width), tree, width, levels), () => dispatch({ type: 'release' }));
  };

  const stepPeriod = (step: -1 | 1 | 'first' | 'last') => {
    const level = heading.current ?? selected.level;
    const from = periodAt(tree, level, focusDay) ?? selected;
    const siblings = periodsAt(tree, level);
    const at = siblings.findIndex((period) => period.id === from.id);
    const target =
      step === 'first' ? siblings[0] : step === 'last' ? siblings[siblings.length - 1] : siblings[at + step];
    if (target && target.id !== from.id) selectPeriod(target);
  };

  const stepLevel = (step: -1 | 1) => {
    const level = heading.current ?? selected.level;
    if (level === 'custom') return;
    const target = levels[levels.indexOf(level) + step];
    const period = target ? periodAt(tree, target, focusDay) : null;
    if (period) selectPeriod(period);
  };

  const zoomStep = (direction: 'in' | 'out') => {
    const current = live.current;
    if (!current) return;
    const layout = layoutRail(current, tree, width);
    const middle = (dayToX(selected.startDay, tree, layout) + dayToX(selected.spanEndDay + 1, tree, layout)) / 2;
    const anchorX = middle >= 0 && middle <= width ? middle : width / 2;
    const scale = current.scale * (direction === 'in' ? 1.7 : 1 / 1.7);
    glideTo(zoomAt(current, scale, anchorX, tree, width, levels, pin !== null));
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

  const fit = view ? fitScale(tree, width) : 0;
  const limits = view ? scaleLimits(levels, fit, width) : null;
  const floor = limits ? (pin ? Math.max(limits.min, fit) : limits.min) : 0;
  const style = useMemo(() => {
    const properties: Record<string, string> = {};
    for (const [name, value] of Object.entries(tokens ?? {})) {
      if (value) properties[TOKEN_PROPERTIES[name as keyof TimelineTokens]] = value;
    }
    return properties as CSSProperties;
  }, [tokens]);
  const minDate =
    minDateProp ??
    dayToIso(monthStartDay(monthIndex(civilFromDay(todayDay).year, civilFromDay(todayDay).month) - 23));

  const classes = ['strata', className].filter(Boolean).join(' ');

  return (
    <div
      ref={setRoot}
      className={classes}
      style={style}
      data-theme={options.theme}
      data-density={options.density}
      data-depth={options.depth && !reducedMotion ? 'on' : 'off'}
    >
      <div className="strata-stage">
        <SummaryPanel
          tree={tree}
          period={selected}
          summaries={summaries}
          panels={panels}
          labels={labels}
          locale={locale}
          showMeasures={options.showMeasures}
          onSelect={selectPeriod}
        />
      </div>

      <div className="strata-controls" role="toolbar" aria-label="Timeline controls">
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
        <div className="strata-controls-end">
          <ZoomButtons
            canZoomIn={Boolean(view && limits && view.scale < limits.max * 0.999)}
            canZoomOut={Boolean(view && limits && view.scale > floor * 1.001)}
            onZoom={zoomStep}
          />
          <OptionsMenu
            options={options}
            labels={labels}
            sources={sources}
            sourceId={sourceId}
            reducedMotion={reducedMotion}
            container={root}
            onChange={changeOptions}
            onSourceChange={(id) => onSourceChange?.(id)}
          />
        </div>
      </div>

      <div ref={railAreaRef} className="strata-rail-area">
        {view && selected.level !== 'custom' ? (
          <Rail
            tree={tree}
            levels={levels}
            view={view}
            width={width}
            activeLevel={selected.level}
            pinned={lock !== null}
            selected={selected}
            lineage={lineage}
            todayDay={todayDay}
            summaries={summaries}
            locale={locale}
            labels={labels}
            onGestureStart={stopMotion}
            onPan={pan}
            onZoom={zoom}
            onFling={fling}
            onSelect={selectPeriod}
            onStepPeriod={(step) => fromKeys(() => stepPeriod(step))}
            onStepLevel={(step) => fromKeys(() => stepLevel(step))}
            onZoomStep={(direction) => fromKeys(() => zoomStep(direction))}
          />
        ) : null}
        {state.range.kind === 'custom' ? (
          <Brush
            minDay={isoToDay(minDate)}
            maxDay={todayDay}
            startDay={selected.startDay}
            endDay={selected.endDay}
            width={width}
            locale={locale}
            onCommit={(start, end) => changeRange({ kind: 'custom', start: dayToIso(start), end: dayToIso(end) })}
          />
        ) : null}
      </div>

      <p className="strata-sr-only" role="status">
        {labels.levels[selected.level]}: {formatPeriod(selected, { locale })}
      </p>
    </div>
  );
}
