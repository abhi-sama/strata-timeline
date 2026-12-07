import { useMemo, useState } from 'react';
import {
  type RangeValue,
  StrataTimeline,
  type ThemeChoice,
  type TimelineOptions,
  type TimelineTokens,
  isIsoDate,
  todayIso,
} from '../src';
import { Segmented } from '../src/components/Controls';
import { type DemoState, type Gate, SOURCES, createGate, createMockSource, datasetById, isDemoState } from './data/source';
import { demoPanels } from './panels';

/**
 * The demo is the component and nothing else. A few URL parameters make it
 * scriptable for tests and screenshots:
 *
 *   ?dataset=institution   open the second sample source
 *   ?today=2026-12-06      pin the current date
 *   ?state=first-run       start with nothing generated (also partial, no-data; default ready)
 *   ?speed=0               answer summary requests without the simulated delay
 *   ?hold=1                hold every write of a generation until the page's `strataGate.release(n)` lets one through
 *   ?hold=load             the same, and hold the loading of what exists too
 *   ?fail=1                fail the first request, to see the error state
 *   ?fail=generate         fail the first generation part-way
 *   ?theme=dark            start in a theme (system, light, dark)
 *   ?store=0               do not remember options between visits
 *   ?palette=cobalt        swap the palette through tokens, to show a host can
 */

/** An alternative palette, set entirely through tokens. */
const COBALT: TimelineTokens = {
  paper: 'light-dark(oklch(0.992 0.003 250), oklch(0.19 0.012 255))',
  paper2: 'light-dark(oklch(0.962 0.008 250), oklch(0.155 0.012 255))',
  surface: 'light-dark(oklch(1 0 0), oklch(0.245 0.014 255))',
  accent: 'light-dark(oklch(0.56 0.17 258), oklch(0.72 0.13 255))',
  accentInk: 'light-dark(oklch(0.46 0.16 258), oklch(0.82 0.09 250))',
  onAccent: 'light-dark(oklch(0.99 0.005 250), oklch(0.17 0.03 255))',
  accentWash: 'light-dark(oklch(0.945 0.03 255), oklch(0.3 0.05 258))',
  accentLine: 'light-dark(oklch(0.78 0.08 255), oklch(0.48 0.09 258))',
};

const STATE_NAMES: Record<DemoState, string> = {
  ready: 'All ready',
  'first-run': 'First run',
  partial: 'Partial',
  'no-data': 'No data',
};

function readParams() {
  const params = new URLSearchParams(window.location.search);
  const today = params.get('today');
  const speed = Number(params.get('speed') ?? '1');
  const theme = params.get('theme');
  const state = params.get('state');
  return {
    state: isDemoState(state) ? state : 'ready',
    dataset: datasetById(params.get('dataset') ?? undefined).id,
    today: isIsoDate(today) ? today : undefined,
    speed: Number.isFinite(speed) && speed >= 0 ? speed : 1,
    hold: params.get('hold') === '1' || params.get('hold') === 'load',
    holdLoads: params.get('hold') === 'load',
    failFirst: params.get('fail') === '1',
    failGeneration: params.get('fail') === 'generate',
    theme: (theme === 'light' || theme === 'dark' || theme === 'system' ? theme : undefined) as ThemeChoice | undefined,
    store: params.get('store') !== '0',
    tokens: params.get('palette') === 'cobalt' ? COBALT : undefined,
  };
}

export function App() {
  const [params] = useState(readParams);
  const [sourceId, setSourceId] = useState(params.dataset);
  const [state, setState] = useState<DemoState>(params.state);
  const [range, setRange] = useState<RangeValue | undefined>(undefined);
  const [today] = useState(() => params.today ?? todayIso());
  // A test's hand on the mock source: nothing is delivered or written until it is let through.
  const [gate] = useState<Gate | undefined>(() => {
    if (!params.hold) return undefined;
    const held = createGate();
    (window as unknown as { strataGate: Gate }).strataGate = held;
    return held;
  });

  // A new source for each start state: what a service has generated belongs to that state.
  const source = useMemo(
    () =>
      createMockSource({
        today,
        speed: params.speed,
        state,
        failFirst: params.failFirst,
        failGeneration: params.failGeneration,
        gate,
        holdLoads: params.holdLoads,
      }),
    [today, state, params.speed, params.failFirst, params.failGeneration, gate, params.holdLoads],
  );
  const defaultOptions = useMemo<Partial<TimelineOptions>>(
    () => (params.theme ? { theme: params.theme } : {}),
    [params.theme],
  );

  const setParam = (name: string, value: string | null) => {
    const url = new URL(window.location.href);
    if (value === null) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
    window.history.replaceState(null, '', url);
  };

  const changeSource = (id: string) => {
    setSourceId(id);
    setParam('dataset', id);
  };

  const changeState = (next: DemoState) => {
    setState(next);
    setParam('state', next === 'ready' ? null : next);
  };

  return (
    <StrataTimeline
      // The component keeps what it has been given, so a different start state is a fresh component.
      key={state}
      onRequestSummaries={source.load}
      onGenerateSummaries={source.generate}
      estimateGeneration={source.estimate}
      emptyAction={
        <button type="button" className="strata-button" onClick={() => changeState('first-run')}>
          Add the sample data
        </button>
      }
      today={today}
      defaultRange={range}
      onRangeChange={setRange}
      sources={SOURCES}
      sourceId={sourceId}
      onSourceChange={changeSource}
      optionsExtra={
        <div className="strata-option">
          <span className="strata-option-label">Demo: start state</span>
          <Segmented
            label="Demo: start state"
            value={state}
            options={Object.entries(STATE_NAMES).map(([value, label]) => ({ value: value as DemoState, label }))}
            onChange={changeState}
          />
        </div>
      }
      defaultOptions={defaultOptions}
      panels={demoPanels}
      tokens={params.tokens}
      storageKey={params.store ? 'strata-timeline-demo' : null}
      locale="en"
    />
  );
}
