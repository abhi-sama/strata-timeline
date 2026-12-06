import { type PeriodSummary, type SummaryLoader, type TimelineSource, isoToDay } from '../../src';
import { type DatasetDef, composeSummary } from './compose';
import { institution } from './institution';
import { therapy } from './therapy';

export const DATASETS: DatasetDef[] = [therapy, institution];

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

export interface MockSourceOptions {
  today: string;
  /** Multiplies every simulated delay. 0 answers on the next tick. */
  speed?: number;
  /** Fail the first request, to show the error state. */
  failFirst?: boolean;
}

/**
 * A stand-in for a summarising service. Leaves are answered first, in small
 * batches; each coarser level follows once the level below it is done, the
 * way a service that builds quarters from months would deliver them.
 */
export function createMockLoader({ today, speed = 1, failFirst = false }: MockSourceOptions): SummaryLoader {
  const todayDay = isoToDay(today);
  let shouldFail = failFirst;

  return async (request, deliver) => {
    const dataset = datasetById(request.sourceId);
    const { signal } = request;

    if (shouldFail) {
      // A request that is abandoned before it fails does not count as the failure.
      await wait(700 * speed, signal);
      shouldFail = false;
      throw new Error('The summary service did not respond.');
    }

    for (const level of request.tree.levels) {
      const periods = request.periods.filter((period) => period.level === level);
      if (periods.length === 0) continue;
      await wait((level === 'month' || level === 'custom' ? 420 : 520) * speed, signal);
      // Most recent first: that is where the reader is looking.
      const queue = [...periods].reverse();
      while (queue.length > 0) {
        const batch = queue.splice(0, level === 'month' ? 3 : 2);
        const summaries: PeriodSummary[] = batch.map((period) => composeSummary(dataset, period, todayDay));
        deliver(summaries);
        if (queue.length > 0) await wait(170 * speed, signal);
      }
    }
  };
}
