import { type RefObject, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { type Period, type PeriodTree, inBuildOrder } from './lib/periods';
import type { PeriodSummary, SummaryLoader, TimelineOptions } from './types';

/** Width of an element's content box, kept current with a ResizeObserver. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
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
  depth: true,
  theme: 'system',
};

function readStoredOptions(key: string | null, defaults: TimelineOptions): TimelineOptions {
  if (!key || typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return defaults;
    const stored: unknown = JSON.parse(raw);
    if (typeof stored !== 'object' || stored === null) return defaults;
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
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked; the choice still applies for this visit.
    }
  };
  return [options, update];
}

/** `empty` covers both a period the host marked empty and one it returned nothing for. */
export type SummaryStatus = 'ready' | 'loading' | 'failed' | 'empty';

export interface Summaries {
  get(id: string): PeriodSummary | undefined;
  statusOf(period: Period): SummaryStatus;
  error: Error | null;
  retry(): void;
}

type Store = ReadonlyMap<string, ReadonlyMap<string, PeriodSummary>>;
const NO_SUMMARIES: ReadonlyMap<string, PeriodSummary> = new Map();

interface RequestMark {
  tree: PeriodTree;
  sourceKey: string;
  attempt: number;
}

function sameRequest(a: RequestMark | null, b: RequestMark): boolean {
  return a !== null && a.tree === b.tree && a.sourceKey === b.sourceKey && a.attempt === b.attempt;
}

/**
 * Loads the summaries a tree needs and keeps the ones already received.
 * Summaries are kept per source, so a period shared by two ranges is asked for
 * once and switching back to a source is immediate.
 */
export function useSummaries(tree: PeriodTree, loader: SummaryLoader, sourceId: string | undefined): Summaries {
  const sourceKey = sourceId ?? '';
  const [store, setStore] = useState<Store>(() => new Map());
  const [failure, setFailure] = useState<(RequestMark & { error: Error }) | null>(null);
  const [settled, setSettled] = useState<RequestMark | null>(null);
  const [attempt, setAttempt] = useState(0);

  const summaries = store.get(sourceKey) ?? NO_SUMMARIES;
  const current: RequestMark = { tree, sourceKey, attempt };

  const missingPeriods = useEffectEvent(() => inBuildOrder(tree).filter((period) => !summaries.has(period.id)));

  useEffect(() => {
    const periods = missingPeriods();
    if (periods.length === 0) return;
    const mark: RequestMark = { tree, sourceKey, attempt };
    const controller = new AbortController();
    const deliver = (items: PeriodSummary[]) => {
      if (controller.signal.aborted || items.length === 0) return;
      setStore((previous) => {
        const next = new Map(previous);
        const merged = new Map(previous.get(sourceKey));
        for (const item of items) merged.set(item.id, item);
        next.set(sourceKey, merged);
        return next;
      });
    };
    loader({ range: tree.range, periods, tree, sourceId, signal: controller.signal }, deliver)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result) deliver(result);
        setSettled(mark);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        const error = reason instanceof Error ? reason : new Error(String(reason));
        setFailure({ ...mark, error });
      });
    return () => controller.abort(new DOMException('The request was superseded.', 'AbortError'));
  }, [tree, loader, sourceKey, sourceId, attempt]);

  const failed = sameRequest(failure, current);
  const done = sameRequest(settled, current);

  return {
    get: (id) => summaries.get(id),
    statusOf: (period) => {
      const summary = summaries.get(period.id);
      if (summary) return summary.empty || !summary.summary?.trim() ? 'empty' : 'ready';
      if (failed) return 'failed';
      return done ? 'empty' : 'loading';
    },
    error: failed ? failure!.error : null,
    retry: () => setAttempt((value) => value + 1),
  };
}
