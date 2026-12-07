import { describe, expect, it } from 'vitest';
import {
  type GenerationRun,
  type SummaryStatus,
  availabilityOf,
  defaultEstimate,
  formatWait,
  isMissing,
  missingPeriods,
  rangeStage,
  remainingPeriods,
  roundProgress,
  roundsOf,
  runReducer,
  statusOf,
} from './generation';
import { type RangePreset, buildPeriodTree, inBuildOrder, periodsAt } from './periods';

const TODAY = '2026-12-06';
const preset = (name: RangePreset) => buildPeriodTree({ kind: 'preset', preset: name }, { today: TODAY, alignment: 'rolling' });
const custom = () => buildPeriodTree({ kind: 'custom', start: '2026-09-14', end: '2026-11-02' }, { today: TODAY });

const settled = { load: 'settled', generating: false } as const;
const pending = { load: 'pending', generating: false } as const;

describe('what a host says about a period', () => {
  it('reads a summary with text as available, without the host having to say so', () => {
    expect(availabilityOf({ summary: 'A month of steady interest.' })).toBe('available');
    expect(availabilityOf({ summary: 'A month of steady interest.', availability: 'available' })).toBe('available');
  });

  it('reads an answer marked empty, or with no text, as no data', () => {
    expect(availabilityOf({ empty: true, summary: 'Visits were paused.' })).toBe('no-data');
    expect(availabilityOf({})).toBe('no-data');
    expect(availabilityOf({ summary: '   ' })).toBe('no-data');
    expect(availabilityOf({ availability: 'available' })).toBe('no-data');
  });

  it('takes any other availability at its word, whatever else the answer carries', () => {
    expect(availabilityOf({ availability: 'not-generated' })).toBe('not-generated');
    expect(availabilityOf({ availability: 'generating', summary: 'An earlier draft.' })).toBe('generating');
    expect(availabilityOf({ availability: 'failed' })).toBe('failed');
    expect(availabilityOf({ availability: 'no-data', summary: 'Nothing was logged.' })).toBe('no-data');
  });
});

describe('how a period is drawn', () => {
  it('is loading until the request answers, then empty when the host returned nothing for it', () => {
    expect(statusOf(undefined, pending)).toBe('loading');
    expect(statusOf(undefined, settled)).toBe('empty');
    expect(statusOf(undefined, { load: 'failed', generating: false })).toBe('failed');
  });

  it('follows the availability the host reported', () => {
    expect(statusOf({ summary: 'Text.' }, settled)).toBe('ready');
    expect(statusOf({ empty: true }, settled)).toBe('empty');
    expect(statusOf({ availability: 'not-generated' }, settled)).toBe('not-generated');
    expect(statusOf({ availability: 'failed' }, settled)).toBe('generation-failed');
  });

  it('shows a period the host is already generating as in progress only while the request is open', () => {
    expect(statusOf({ availability: 'generating' }, pending)).toBe('generating');
    // Nothing more can arrive once the request has answered, so the reader is offered to generate it.
    expect(statusOf({ availability: 'generating' }, settled)).toBe('not-generated');
  });

  it('shows a period being generated as in progress, even over a summary it already has', () => {
    expect(statusOf({ availability: 'not-generated' }, { load: 'settled', generating: true })).toBe('generating');
    expect(statusOf({ summary: 'The earlier summary.' }, { load: 'settled', generating: true })).toBe('generating');
  });

  it('counts a period that was never generated, or whose generation failed, as missing', () => {
    const statuses: SummaryStatus[] = ['ready', 'loading', 'empty', 'failed', 'not-generated', 'generating', 'generation-failed'];
    expect(statuses.filter(isMissing)).toEqual(['not-generated', 'generation-failed']);
  });
});

describe('the state of a whole range', () => {
  const all = (status: SummaryStatus, count: number): SummaryStatus[] => Array.from({ length: count }, () => status);

  it('is still loading while any period is on its way', () => {
    expect(rangeStage([...all('ready', 3), 'loading'])).toBe('loading');
    expect(rangeStage([...all('not-generated', 3), 'generating'])).toBe('loading');
    expect(rangeStage(all('loading', 19))).toBe('loading');
  });

  it('has no data when every period has none', () => {
    expect(rangeStage(all('empty', 19))).toBe('no-data');
    expect(rangeStage(['empty'])).toBe('no-data');
  });

  it('is a first run when nothing is ready and something can be generated', () => {
    expect(rangeStage(all('not-generated', 19))).toBe('start');
    expect(rangeStage(['empty', 'not-generated', 'empty'])).toBe('start');
    expect(rangeStage(['generation-failed', 'not-generated'])).toBe('start');
  });

  it('is partly generated when some periods are ready and some are missing', () => {
    expect(rangeStage([...all('ready', 13), ...all('not-generated', 6)])).toBe('partial');
    expect(rangeStage(['ready', 'empty', 'generation-failed'])).toBe('partial');
  });

  it('is ready when nothing is missing, with or without gaps, and when a request failed outright', () => {
    expect(rangeStage(all('ready', 19))).toBe('ready');
    expect(rangeStage(['ready', 'empty', 'ready'])).toBe('ready');
    // A failed request is not a range to generate: its cards say so and offer the request again.
    expect(rangeStage(all('failed', 19))).toBe('ready');
  });

  it('lists the missing periods in build order', () => {
    const tree = preset('1y');
    const months = periodsAt(tree, 'month');
    const year = periodsAt(tree, 'year')[0]!;
    const status = (id: string): SummaryStatus =>
      id === months[11]!.id || id === year.id ? 'not-generated' : id === months[10]!.id ? 'generation-failed' : 'ready';
    expect(missingPeriods(tree, (period) => status(period.id)).map((period) => period.id)).toEqual([
      months[10]!.id,
      months[11]!.id,
      year.id,
    ]);
  });
});

describe('what a generation will produce', () => {
  const totals = (name: RangePreset) => {
    const tree = preset(name);
    return roundsOf(tree, inBuildOrder(tree)).map((round) => [round.level, round.periods.length]);
  };

  it('is 19 summaries for one year: 12 monthly, 4 quarterly, 2 half-yearly and 1 yearly', () => {
    expect(totals('1y')).toEqual([
      ['month', 12],
      ['quarter', 4],
      ['half', 2],
      ['year', 1],
    ]);
  });

  it('is 38 for two years, 9 for six months and 4 for three months', () => {
    expect(totals('2y')).toEqual([
      ['month', 24],
      ['quarter', 8],
      ['half', 4],
      ['year', 2],
    ]);
    expect(totals('6m')).toEqual([
      ['month', 6],
      ['quarter', 2],
      ['half', 1],
    ]);
    expect(totals('3m')).toEqual([
      ['month', 3],
      ['quarter', 1],
    ]);
  });

  it('is one summary for a custom range', () => {
    const tree = custom();
    expect(roundsOf(tree, inBuildOrder(tree)).map((round) => [round.level, round.periods.length])).toEqual([['custom', 1]]);
  });

  it('puts each round after the one it is built from, whatever order the periods were given in, and leaves out empty rounds', () => {
    const tree = preset('1y');
    const year = periodsAt(tree, 'year')[0]!;
    const months = periodsAt(tree, 'month').slice(9);
    const rounds = roundsOf(tree, [year, ...[...months].reverse()]);
    expect(rounds.map((round) => round.level)).toEqual(['month', 'year']);
    expect(rounds[0]!.periods.map((period) => period.id)).toEqual(months.map((period) => period.id));
  });
});

describe('a generation under way', () => {
  const tree = preset('1y');
  const periods = inBuildOrder(tree);
  const months = periodsAt(tree, 'month');
  const quarters = periodsAt(tree, 'quarter');
  const start = () => runReducer(null, { type: 'start', periods })!;
  const deliver = (run: GenerationRun | null, ids: string[]) => runReducer(run, { type: 'delivered', ids })!;

  it('starts with every requested period still to come', () => {
    const run = start();
    expect(run.phase).toBe('running');
    expect(run.arrived.size).toBe(0);
    expect(remainingPeriods(run)).toHaveLength(19);
  });

  it('counts each summary as it is delivered, once, and ignores periods it did not ask for', () => {
    let run = start();
    run = deliver(run, [months[11]!.id, months[10]!.id]);
    run = deliver(run, [months[11]!.id, 'month:1999-01-01:1999-01-31']);
    expect(run.arrived.size).toBe(2);
    expect(remainingPeriods(run)).toHaveLength(17);
  });

  it('shows the rounds in order with their counts, the first unfinished one active', () => {
    let run = start();
    expect(roundProgress(roundsOf(tree, run.periods), run.arrived)).toEqual([
      { level: 'month', total: 12, done: 0, state: 'active' },
      { level: 'quarter', total: 4, done: 0, state: 'waiting' },
      { level: 'half', total: 2, done: 0, state: 'waiting' },
      { level: 'year', total: 1, done: 0, state: 'waiting' },
    ]);

    run = deliver(run, months.map((month) => month.id));
    run = deliver(run, [quarters[3]!.id]);
    expect(roundProgress(roundsOf(tree, run.periods), run.arrived)).toEqual([
      { level: 'month', total: 12, done: 12, state: 'done' },
      { level: 'quarter', total: 4, done: 1, state: 'active' },
      { level: 'half', total: 2, done: 0, state: 'waiting' },
      { level: 'year', total: 1, done: 0, state: 'waiting' },
    ]);
  });

  it('marks a later round active too when a host delivers ahead of the order', () => {
    const run = deliver(start(), [quarters[0]!.id]);
    expect(roundProgress(roundsOf(tree, run.periods), run.arrived).map((round) => round.state)).toEqual([
      'active',
      'active',
      'waiting',
      'waiting',
    ]);
  });

  it('ends when it finishes or is cancelled', () => {
    const run = deliver(start(), periods.map((period) => period.id));
    expect(remainingPeriods(run)).toHaveLength(0);
    expect(runReducer(run, { type: 'end' })).toBeNull();
    expect(runReducer(deliver(start(), [months[11]!.id]), { type: 'end' })).toBeNull();
  });

  it('keeps what arrived when it fails, and a retry asks only for the rest', () => {
    let run = deliver(start(), months.slice(7).map((month) => month.id));
    run = runReducer(run, { type: 'failed', error: new Error('The service did not respond.') })!;
    expect(run.phase).toBe('failed');
    expect(run.phase === 'failed' && run.error.message).toBe('The service did not respond.');
    expect(run.arrived.size).toBe(5);

    const rest = remainingPeriods(run);
    expect(rest).toHaveLength(14);
    expect(rest[0]!.id).toBe(months[0]!.id);

    const retry = runReducer(run, { type: 'start', periods: rest })!;
    expect(retry.phase).toBe('running');
    expect(retry.periods).toHaveLength(14);
    expect(retry.arrived.size).toBe(0);
  });

  it('does not count deliveries after it has failed, and has nothing to do with no generation under way', () => {
    const failed = runReducer(start(), { type: 'failed', error: new Error('Stopped.') })!;
    expect(runReducer(failed, { type: 'delivered', ids: [months[0]!.id] })).toBe(failed);
    expect(runReducer(null, { type: 'delivered', ids: [months[0]!.id] })).toBeNull();
    expect(runReducer(null, { type: 'failed', error: new Error('Stopped.') })).toBeNull();
  });
});

describe('the approximate wait', () => {
  it('is 15 to 30 seconds for the 19 summaries of one year, by default', () => {
    expect(formatWait(defaultEstimate(19))).toBe('about 15 to 30 seconds');
  });

  it('scales with the number of summaries', () => {
    expect(formatWait(defaultEstimate(38))).toBe('about 30 to 60 seconds');
    expect(formatWait(defaultEstimate(9))).toBe('about 5 to 15 seconds');
    expect(formatWait(defaultEstimate(4))).toBe('a few seconds');
    expect(formatWait(defaultEstimate(1))).toBe('a few seconds');
  });

  it('writes a host estimate in seconds as a round figure, or as minutes when it is long', () => {
    expect(formatWait(3)).toBe('a few seconds');
    expect(formatWait(22)).toBe('about 20 seconds');
    expect(formatWait([40, 20])).toBe('about 20 to 40 seconds');
    expect(formatWait(60)).toBe('about 60 seconds');
    expect(formatWait([50, 100])).toBe('about 1 to 2 minutes');
    expect(formatWait(95)).toBe('about 2 minutes');
    expect(formatWait([45, 80])).toBe('about 45 to 80 seconds');
    expect(formatWait([240, 600])).toBe('about 4 to 10 minutes');
  });
});
