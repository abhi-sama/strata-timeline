import { useMemo, useState } from 'react';
import {
  StrataTimeline,
  type ThemeChoice,
  type TimelineOptions,
  type TimelineTokens,
  isIsoDate,
  todayIso,
} from '../src';
import { SOURCES, createMockLoader, datasetById } from './data/source';
import { demoPanels } from './panels';

/**
 * The demo is the component and nothing else. A few URL parameters make it
 * scriptable for tests and screenshots:
 *
 *   ?dataset=institution   open the second sample source
 *   ?today=2026-12-06      pin the current date
 *   ?speed=0               answer summary requests without the simulated delay
 *   ?fail=1                fail the first request, to see the error state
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
function readParams() {
  const params = new URLSearchParams(window.location.search);
  const today = params.get('today');
  const speed = Number(params.get('speed') ?? '1');
  const theme = params.get('theme');
  return {
    dataset: datasetById(params.get('dataset') ?? undefined).id,
    today: isIsoDate(today) ? today : undefined,
    speed: Number.isFinite(speed) && speed >= 0 ? speed : 1,
    failFirst: params.get('fail') === '1',
    theme: (theme === 'light' || theme === 'dark' || theme === 'system' ? theme : undefined) as ThemeChoice | undefined,
    store: params.get('store') !== '0',
    tokens: params.get('palette') === 'cobalt' ? COBALT : undefined,
  };
}

export function App() {
  const [params] = useState(readParams);
  const [sourceId, setSourceId] = useState(params.dataset);
  const [today] = useState(() => params.today ?? todayIso());

  const loader = useMemo(
    () => createMockLoader({ today, speed: params.speed, failFirst: params.failFirst }),
    [today, params.speed, params.failFirst],
  );
  const defaultOptions = useMemo<Partial<TimelineOptions>>(
    () => (params.theme ? { theme: params.theme } : {}),
    [params.theme],
  );

  const changeSource = (id: string) => {
    setSourceId(id);
    const url = new URL(window.location.href);
    url.searchParams.set('dataset', id);
    window.history.replaceState(null, '', url);
  };

  return (
    <StrataTimeline
      onRequestSummaries={loader}
      today={today}
      sources={SOURCES}
      sourceId={sourceId}
      onSourceChange={changeSource}
      defaultOptions={defaultOptions}
      panels={demoPanels}
      tokens={params.tokens}
      storageKey={params.store ? 'strata-timeline-demo' : null}
      locale="en"
    />
  );
}
