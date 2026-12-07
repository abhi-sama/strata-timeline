import { type Period, type PeriodLevel, type PeriodTree, inBuildOrder } from './periods';

/**
 * What a host says about one period's summary.
 *
 * - `available`: the summary is here.
 * - `not-generated`: there is something to summarise, and no summary has been made yet.
 * - `generating`: the host is already making it and will deliver it on this request.
 * - `no-data`: there is nothing to summarise.
 * - `failed`: the host tried to make it and could not.
 */
export type Availability = 'available' | 'not-generated' | 'generating' | 'no-data' | 'failed';

/** How a period is drawn: what the host reported, joined with where the requests stand. */
export type SummaryStatus =
  | 'ready'
  | 'loading'
  | 'empty'
  /** The request that reads what exists failed. */
  | 'failed'
  | 'not-generated'
  | 'generating'
  | 'generation-failed';

/** What is added to a period's name, for a screen reader, when its summary is not there to read. */
export const STATUS_SPOKEN: Record<SummaryStatus, string> = {
  ready: '',
  loading: ', loading',
  empty: ', nothing recorded',
  failed: ', could not be loaded',
  'not-generated': ', not generated yet',
  generating: ', being generated',
  'generation-failed': ', could not be generated',
};

/** The parts of a host's answer that decide a period's state. */
export interface Reported {
  summary?: string;
  empty?: boolean;
  availability?: Availability;
}

/** The availability a host's answer amounts to. An answer that does not state one is judged by its text. */
export function availabilityOf(reported: Reported): Availability {
  if (reported.availability && reported.availability !== 'available') return reported.availability;
  return reported.empty || !reported.summary?.trim() ? 'no-data' : 'available';
}

export interface StatusContext {
  /** The request that reads what exists: still open, answered, or failed. */
  load: 'pending' | 'settled' | 'failed';
  /** The period is part of a generation under way and has not arrived yet. */
  generating: boolean;
}

export function statusOf(reported: Reported | undefined, context: StatusContext): SummaryStatus {
  if (context.generating) return 'generating';
  if (!reported) return context.load === 'failed' ? 'failed' : context.load === 'settled' ? 'empty' : 'loading';
  switch (availabilityOf(reported)) {
    case 'available':
      return 'ready';
    case 'no-data':
      return 'empty';
    case 'failed':
      return 'generation-failed';
    case 'generating':
      // Once the request has answered nothing more can arrive on it, so the period is offered for generation.
      return context.load === 'pending' ? 'generating' : 'not-generated';
    case 'not-generated':
      return 'not-generated';
  }
}

/** A period with something to summarise and no summary: never generated, or its generation failed. */
export function isMissing(status: SummaryStatus): boolean {
  return status === 'not-generated' || status === 'generation-failed';
}

/**
 * Where a whole range stands.
 *
 * - `loading`: something is still on its way.
 * - `no-data`: no period has anything to summarise.
 * - `start`: nothing is ready and something can be generated: a first run.
 * - `partial`: some periods are ready and some are missing.
 * - `ready`: nothing is missing.
 */
export type RangeStage = 'loading' | 'no-data' | 'start' | 'partial' | 'ready';

export function rangeStage(statuses: readonly SummaryStatus[]): RangeStage {
  let ready = 0;
  let empty = 0;
  let missing = 0;
  for (const status of statuses) {
    if (status === 'loading' || status === 'generating') return 'loading';
    if (status === 'ready') ready += 1;
    else if (status === 'empty') empty += 1;
    else if (isMissing(status)) missing += 1;
  }
  if (statuses.length > 0 && empty === statuses.length) return 'no-data';
  if (missing === 0) return 'ready';
  return ready > 0 ? 'partial' : 'start';
}

/** The periods of a range that could be generated and have not been, each after the periods it is built from. */
export function missingPeriods(tree: PeriodTree, status: (period: Period) => SummaryStatus): Period[] {
  return inBuildOrder(tree).filter((period) => isMissing(status(period)));
}

/** The summaries of one level, produced together. */
export interface Round {
  level: PeriodLevel;
  periods: Period[];
}

/** A request's periods as rounds in build order: each level after the level it is built from. */
export function roundsOf(tree: PeriodTree, periods: readonly Period[]): Round[] {
  const asked = new Set(periods.map((period) => period.id));
  const rounds: Round[] = [];
  for (const level of tree.levels) {
    const inRound = (tree.byLevel[level] ?? []).filter((period) => asked.has(period.id));
    if (inRound.length > 0) rounds.push({ level, periods: inRound });
  }
  return rounds;
}

export interface RoundProgress {
  level: PeriodLevel;
  total: number;
  done: number;
  state: 'waiting' | 'active' | 'done';
}

/** How far each round has come. The first unfinished round is the one being worked on. */
export function roundProgress(rounds: readonly Round[], arrived: ReadonlySet<string>): RoundProgress[] {
  let leading = true;
  return rounds.map((round) => {
    const total = round.periods.length;
    const done = round.periods.filter((period) => arrived.has(period.id)).length;
    const finished = done === total;
    const state = finished ? 'done' : leading || done > 0 ? 'active' : 'waiting';
    if (!finished) leading = false;
    return { level: round.level, total, done, state };
  });
}

/** One explicit request to generate, from the reader asking to its end. */
export type GenerationRun =
  | { phase: 'running'; periods: Period[]; arrived: ReadonlySet<string> }
  | { phase: 'failed'; periods: Period[]; arrived: ReadonlySet<string>; error: Error };

export type RunEvent =
  | { type: 'start'; periods: Period[] }
  /** Summaries arrived for these periods. */
  | { type: 'delivered'; ids: string[] }
  | { type: 'failed'; error: Error }
  /** The run finished, was cancelled, or its failure was put aside. */
  | { type: 'end' };

export function runReducer(run: GenerationRun | null, event: RunEvent): GenerationRun | null {
  switch (event.type) {
    case 'start':
      return { phase: 'running', periods: event.periods, arrived: new Set() };
    case 'delivered': {
      if (run?.phase !== 'running') return run;
      const asked = new Set(run.periods.map((period) => period.id));
      const fresh = event.ids.filter((id) => asked.has(id) && !run.arrived.has(id));
      return fresh.length > 0 ? { ...run, arrived: new Set([...run.arrived, ...fresh]) } : run;
    }
    case 'failed':
      return run?.phase === 'running' ? { ...run, phase: 'failed', error: event.error } : run;
    case 'end':
      return null;
  }
}

/** The periods a run asked for that have not arrived, in the order they were asked for. */
export function remainingPeriods(run: GenerationRun): Period[] {
  return run.periods.filter((period) => !run.arrived.has(period.id));
}

/** A wait in seconds: one figure, or a low and a high one. */
export type WaitEstimate = number | readonly [number, number];

/** What to expect when the host gives no estimate: somewhere between 0.8 and 1.6 seconds a summary. */
export function defaultEstimate(count: number): [number, number] {
  return [count * 0.8, count * 1.6];
}

/** A wait in words: "a few seconds", "about 15 to 30 seconds", "about 1 to 2 minutes". */
export function formatWait(estimate: WaitEstimate): string {
  const [low, high] = typeof estimate === 'number' ? [estimate, estimate] : [...estimate].sort((a, b) => a - b);
  if (high! < 8) return 'a few seconds';
  const between = (a: number, b: number, unit: string) =>
    a === b ? `about ${a} ${unit}` : `about ${a} to ${b} ${unit}`;
  if (high! < 90) {
    const from = Math.max(5, Math.round(low! / 5) * 5);
    return between(from, Math.max(from, Math.round(high! / 5) * 5), 'seconds');
  }
  const from = Math.max(1, Math.round(low! / 60));
  return between(from, Math.max(from, Math.round(high! / 60)), 'minutes');
}
