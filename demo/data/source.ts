import { type Period, type PeriodSummary, type SummaryLoader, type TimelineSource, isoToDay } from '../../src';
import { type DatasetDef, composeSummary } from './compose';
import { institution } from './institution';
import { research } from './research';
import { retail } from './retail';
import { support } from './support';
import { therapy } from './therapy';
import { wealth } from './wealth';

export const DATASETS: DatasetDef[] = [therapy, institution, wealth, research, support, retail];

export const SOURCES: TimelineSource[] = DATASETS.map(({ id, label, description }) => ({ id, label, description }));

export function datasetById(id: string | undefined): DatasetDef {
  return DATASETS.find((dataset) => dataset.id === id) ?? therapy;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

/**
 * Where the demo starts.
 *
 * - `ready`: every summary of a preset range exists, as a returning reader finds it.
 * - `first-run`: there is data and nothing has been generated yet.
 * - `partial`: summaries were last generated three months ago; everything that touches the months since is missing.
 * - `no-data`: nothing has been recorded at all.
 *
 * A custom range is never there in advance: it is generated when asked for.
 */
export const DEMO_STATES = ['ready', 'first-run', 'partial', 'no-data'] as const;
export type DemoState = (typeof DEMO_STATES)[number];

export function isDemoState(value: unknown): value is DemoState {
  return DEMO_STATES.includes(value as DemoState);
}

export interface MockSourceOptions {
  today: string;
  /** Multiplies every simulated delay. 0 answers on the next tick. */
  speed?: number;
  state?: DemoState;
  /** Fail the first request for what exists, to show the error state. */
  failFirst?: boolean;
  /** Fail the first generation part-way, to show what is kept and the retry. */
  failGeneration?: boolean;
}

export interface MockSource {
  /** Reads what exists. Never generates. */
  load: SummaryLoader;
  /** Generates what it is asked for, in rounds, as a service that builds quarters from months would. */
  generate: SummaryLoader;
  /** Seconds a generation of these periods takes at the simulated pace, as a low and a high figure. */
  estimate(periods: Period[]): [number, number];
}

/** Seconds to write one summary at each level, before `speed`. A coarser summary reads more, so it takes longer. */
const WRITE_SECONDS: Record<Period['level'], number> = { month: 1, quarter: 1.1, half: 1.3, year: 1.6, custom: 2.8 };

/** How many summaries arrive before a generation that is set to fail does. */
const FAIL_AFTER = 5;

/** A repeatable figure between -0.5 and 0.5, so no two summaries take quite the same time. */
function jitter(seed: number): number {
  const x = Math.sin(seed * 78.233) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

/**
 * A stand-in for a summarising service, with nothing behind it: the summaries
 * are composed from the demo's fact base. What has been generated is kept for
 * the life of the page, as a service's own cache would keep it.
 */
export function createMockSource({
  today,
  speed = 1,
  state = 'ready',
  failFirst = false,
  failGeneration = false,
}: MockSourceOptions): MockSource {
  const todayDay = isoToDay(today);
  let failLoad = failFirst;
  let failNextGeneration = failGeneration;
  const generated = new Map<string, Map<string, PeriodSummary>>();
  const generatedFor = (sourceId: string) => {
    let known = generated.get(sourceId);
    if (!known) generated.set(sourceId, (known = new Map()));
    return known;
  };

  // "Partial": the last run was before the two months that precede the one in progress.
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const staleFrom = isoToDay(`${month > 2 ? year : year - 1}-${String(((month + 9) % 12) + 1).padStart(2, '0')}-01`);

  /** Whether a summary was there before the page opened. */
  const existed = (period: Period): boolean => {
    if (period.level === 'custom') return false;
    if (state === 'ready') return true;
    if (state === 'partial') return period.spanEndDay < staleFrom;
    return false;
  };

  const load: SummaryLoader = async (request, deliver) => {
    const dataset = datasetById(request.sourceId);
    const known = generatedFor(dataset.id);
    const { signal } = request;

    if (failLoad) {
      // A request that is abandoned before it fails does not count as the failure.
      await wait(700 * speed, signal);
      failLoad = false;
      throw new Error('The summary service did not respond.');
    }

    if (state === 'no-data') {
      await wait(240 * speed, signal);
      return request.periods.map((period) => ({ id: period.id, availability: 'no-data' as const }));
    }

    // What is not there is known at once: looking it up costs nothing.
    const absent = request.periods.filter((period) => !known.has(period.id) && !existed(period));
    const present = request.periods.filter((period) => known.has(period.id) || existed(period));
    if (absent.length > 0) {
      await wait(240 * speed, signal);
      deliver(absent.map((period) => ({ id: period.id, availability: 'not-generated' as const })));
    }

    for (const level of request.tree.levels) {
      const periods = present.filter((period) => period.level === level);
      if (periods.length === 0) continue;
      await wait((level === 'month' || level === 'custom' ? 420 : 520) * speed, signal);
      // Most recent first: that is where the reader is looking.
      const queue = [...periods].reverse();
      while (queue.length > 0) {
        const batch = queue.splice(0, level === 'month' ? 3 : 2);
        deliver(batch.map((period) => known.get(period.id) ?? composeSummary(dataset, period, todayDay)));
        if (queue.length > 0) await wait(170 * speed, signal);
      }
    }
  };

  const writeSeconds = (period: Period) => WRITE_SECONDS[period.level] * (1 + jitter(period.startDay + period.monthCount) * 0.5);

  const generate: SummaryLoader = async (request, deliver) => {
    const dataset = datasetById(request.sourceId);
    const known = generatedFor(dataset.id);
    const { signal } = request;
    let written = 0;
    const failing = failNextGeneration;

    // One round for each level, finest first; within a round the most recent period comes first.
    for (const level of request.tree.levels) {
      const round = request.periods.filter((period) => period.level === level).reverse();
      for (const period of round) {
        await wait(writeSeconds(period) * 1000 * speed, signal);
        if (failing && written >= Math.min(FAIL_AFTER, request.periods.length - 1)) {
          failNextGeneration = false;
          throw new Error('The summary service stopped responding.');
        }
        const summary = composeSummary(dataset, period, todayDay);
        known.set(period.id, summary);
        deliver([summary]);
        written += 1;
      }
    }
  };

  const estimate = (periods: Period[]): [number, number] => {
    const seconds = periods.reduce((sum, period) => sum + WRITE_SECONDS[period.level], 0) * speed;
    return [seconds * 0.75, seconds * 1.4];
  };

  return { load, generate, estimate };
}

/** The mock source's reading half on its own, for a host that never generates. */
export function createMockLoader(options: MockSourceOptions): SummaryLoader {
  return createMockSource(options).load;
}
