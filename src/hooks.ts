import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  type GenerationRun,
  type SummaryStatus,
  availabilityOf,
  remainingPeriods,
  runReducer,
  statusOf,
} from './lib/generation';
import { type Period, type PeriodTree, inBuildOrder } from './lib/periods';
import type { PeriodSummary, SummaryLoader, TimelineOptions } from './types';

/** Width of an element's content box, kept current with a ResizeObserver. */
export function useElementWidth(element: HTMLElement | null): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return width;
}

/**
 * A function that keeps one identity for the life of the component and always
 * calls the latest `callback`. For handlers given to memoised children.
 */
export function useStableCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result {
  const latest = useRef(callback);
  useLayoutEffect(() => {
    latest.current = callback;
  });
  return useCallback((...args: Args) => latest.current(...args), []);
}

function subscribeToMedia(query: string) {
  return (onChange: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  };
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const subscribeReducedMotion = subscribeToMedia(REDUCED_MOTION);

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

export const DEFAULT_OPTIONS: TimelineOptions = {
  openingLevel: 'month',
  alignment: 'calendar',
  includeCurrentMonth: true,
  density: 'comfortable',
  showMeasures: true,
  showFullCardSummaries: false,
  showDetail: true,
  theme: 'light',
};

/** Bumped when the stored options change meaning, so an older visit's choices are not read as today's. */
const OPTIONS_VERSION = 2;

function readStoredOptions(key: string | null, defaults: TimelineOptions): TimelineOptions {
  if (!key || typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return defaults;
    const stored: unknown = JSON.parse(raw);
    if (typeof stored !== 'object' || stored === null) return defaults;
    if ((stored as Record<string, unknown>).version !== OPTIONS_VERSION) return defaults;
    // Keep only keys this version knows, with the type it expects.
    const result: Record<string, unknown> = { ...defaults };
    for (const [name, fallback] of Object.entries(defaults)) {
      const value = (stored as Record<string, unknown>)[name];
      if (typeof value === typeof fallback) result[name] = value;
    }
    return result as unknown as TimelineOptions;
  } catch {
    return defaults;
  }
}

/** Reader preferences, remembered in localStorage when a key is given. */
export function useStoredOptions(
  key: string | null,
  defaults: TimelineOptions,
): [TimelineOptions, (patch: Partial<TimelineOptions>) => void] {
  const [options, setOptions] = useState(() => readStoredOptions(key, defaults));
  const update = (patch: Partial<TimelineOptions>) => {
    const next = { ...options, ...patch };
    setOptions(next);
    if (!key) return;
    try {
      window.localStorage.setItem(key, JSON.stringify({ ...next, version: OPTIONS_VERSION }));
    } catch {
      // Storage can be full or blocked; the choice still applies for this visit.
    }
  };
  return [options, update];
}

export type { SummaryStatus } from './lib/generation';

/** How a generation ended. */
export type GenerationOutcome = 'completed' | 'cancelled' | 'failed';

export interface Generation {
  /** The host can generate, so the reader is offered it. */
  available: boolean;
  /** The request under way or the one that failed, for the range and source on screen. */
  run: GenerationRun | null;
  /** Asks the host to generate these periods. A generation already under way is replaced. */
  start(periods: Period[]): void;
  /** Stops the generation under way and keeps what has arrived. */
  cancel(): void;
  /** Asks again for what a failed generation left undone. */
  retry(): void;
  /** Puts a failed generation aside and keeps what arrived. */
  dismiss(): void;
}

export interface Summaries {
  /** What the host returned for a period: a summary, or only where it stands. */
  get(id: string): PeriodSummary | undefined;
  statusOf(period: Period): SummaryStatus;
  /** Why the request that reads what exists failed. */
  error: Error | null;
  /** Makes that request again. */
  retry(): void;
  generation: Generation;
}

interface CachedSummary {
  value: PeriodSummary;
  /** The lookup that delivered this value. Generated results have no lookup. */
  lookup?: symbol;
}

type Store = ReadonlyMap<string, ReadonlyMap<string, CachedSummary>>;
const NO_SUMMARIES: ReadonlyMap<string, CachedSummary> = new Map();
const NONE_PENDING: ReadonlySet<string> = new Set();

interface RequestMark {
  tree: PeriodTree;
  sourceKey: string;
  attempt: number;
}

function sameRequest(a: RequestMark | null, b: RequestMark): boolean {
  return a !== null && a.tree === b.tree && a.sourceKey === b.sourceKey && a.attempt === b.attempt;
}

/** A generation, with the range and source it was asked for and the means to stop it. */
interface ActiveRun {
  context: Pick<RequestMark, 'tree' | 'sourceKey'>;
  controller: AbortController;
  run: GenerationRun;
}

function toError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error(String(reason));
}

function superseded(): DOMException {
  return new DOMException('The request was superseded.', 'AbortError');
}

function merge(store: Store, sourceKey: string, items: PeriodSummary[], lookup?: symbol): Store {
  const next = new Map(store);
  const merged = new Map(store.get(sourceKey));
  for (const item of items) {
    const existing = merged.get(item.id);
    if (lookup && existing && existing.lookup !== lookup && availabilityOf(existing.value) !== 'generating') continue;
    merged.set(item.id, { value: item, lookup });
  }
  next.set(sourceKey, merged);
  return next;
}

export interface SummaryCallbacks {
  /** A generation ended. `periods` are the ones it was asked for; `arrived` is how many came. */
  onGenerationEnd?(outcome: GenerationOutcome, run: { periods: Period[]; arrived: number }): void;
}

/**
 * Reads the summaries a tree needs, generates them when the reader asks, and
 * keeps the ones already received. Summaries are kept per source, so a period
 * shared by two ranges is asked for once and switching back to a source is
 * immediate.
 */
export function useSummaries(
  tree: PeriodTree,
  loader: SummaryLoader,
  generator: SummaryLoader | undefined,
  sourceId: string | undefined,
  callbacks: SummaryCallbacks = {},
): Summaries {
  const sourceKey = sourceId ?? '';
  const context = useMemo(() => ({ tree, sourceKey }), [tree, sourceKey]);
  const [store, setStore] = useState<Store>(() => new Map());
  const [failure, setFailure] = useState<(RequestMark & { error: Error }) | null>(null);
  const [settled, setSettled] = useState<RequestMark | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState<ActiveRun | null>(null);

  const summaries = store.get(sourceKey) ?? NO_SUMMARIES;
  const current: RequestMark = { tree, sourceKey, attempt };

  // A period the host said it was already generating is asked about again: its summary may be there by now.
  const unknownPeriods = useEffectEvent(() =>
    inBuildOrder(tree).filter((period) => {
      const known = summaries.get(period.id);
      return !known || availabilityOf(known.value) === 'generating';
    }),
  );

  useEffect(() => {
    const periods = unknownPeriods();
    if (periods.length === 0) return;
    const mark: RequestMark = { tree, sourceKey, attempt };
    const controller = new AbortController();
    const lookup = Symbol();
    const deliver = (items: PeriodSummary[]) => {
      if (controller.signal.aborted || items.length === 0) return;
      // A summary generated while this request was open is newer than anything the request can say.
      setStore((previous) => merge(previous, sourceKey, items, lookup));
    };
    loader({ range: tree.range, periods, tree, sourceId, signal: controller.signal }, deliver)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result) deliver(result);
        setSettled(mark);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setFailure({ ...mark, error: toError(reason) });
      });
    return () => controller.abort(superseded());
  }, [tree, loader, sourceKey, sourceId, attempt]);

  // A generation belongs to the range and source it was asked for: leaving either stops it.
  const running = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => {
      running.current?.abort(superseded());
      running.current = null;
    },
    [context],
  );

  const ended = useStableCallback((outcome: GenerationOutcome, run: GenerationRun) => {
    callbacks.onGenerationEnd?.(outcome, { periods: run.periods, arrived: run.arrived.size });
  });

  const start = useStableCallback((asked: Period[]) => {
    if (!generator) return;
    const wanted = new Set(asked.map((period) => period.id));
    const periods = inBuildOrder(tree).filter((period) => wanted.has(period.id));
    if (periods.length === 0) return;

    running.current?.abort(superseded());
    const controller = new AbortController();
    running.current = controller;
    let run = runReducer(null, { type: 'start', periods })!;
    const publish = () => setActive({ context, controller, run });
    publish();

    const deliver = (reported: PeriodSummary[]) => {
      if (controller.signal.aborted || running.current !== controller) return;
      const items = reported.filter((item) => {
        const availability = availabilityOf(item);
        return wanted.has(item.id) && (availability === 'available' || availability === 'no-data');
      });
      if (items.length === 0) return;
      setStore((previous) => merge(previous, sourceKey, items));
      run = runReducer(run, { type: 'delivered', ids: items.map((item) => item.id) })!;
      publish();
    };

    const finish = () => {
      running.current = null;
      setActive((now) => (now?.controller === controller ? null : now));
      ended('completed', run);
    };

    const generate = async () => {
      try {
        const result = await generator({ range: tree.range, periods, tree, sourceId, signal: controller.signal }, deliver);
        if (controller.signal.aborted) return;
        if (result) deliver(result);
        if (run.arrived.size !== periods.length) throw new Error('The request ended before every summary arrived.');
        finish();
      } catch (reason) {
        if (controller.signal.aborted) return;
        if (run.arrived.size === periods.length) {
          finish();
          return;
        }
        running.current = null;
        run = runReducer(run, { type: 'failed', error: toError(reason) })!;
        publish();
        ended('failed', run);
      }
    };
    void generate();
  });

  const run = active?.context === context ? active.run : null;

  const cancel = useStableCallback(() => {
    if (run?.phase !== 'running') return;
    running.current?.abort(new DOMException('The reader cancelled the generation.', 'AbortError'));
    running.current = null;
    setActive(null);
    ended('cancelled', run);
  });

  const retryRun = useStableCallback(() => {
    if (run?.phase === 'failed') start(remainingPeriods(run));
  });

  const dismiss = useStableCallback(() => {
    if (run?.phase === 'failed') setActive(null);
  });

  const failed = sameRequest(failure, current);
  const done = sameRequest(settled, current);
  // Stable, so a card that takes it does not redraw on every frame of a gesture.
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  const pending = run?.phase === 'running' ? new Set(remainingPeriods(run).map((period) => period.id)) : NONE_PENDING;
  const load = failed ? 'failed' : done ? 'settled' : 'pending';

  return {
    get: (id) => summaries.get(id)?.value,
    statusOf: (period) => statusOf(summaries.get(period.id)?.value, { load, generating: pending.has(period.id) }),
    error: failed ? failure!.error : null,
    retry,
    generation: { available: generator !== undefined, run, start, cancel, retry: retryRun, dismiss },
  };
}
