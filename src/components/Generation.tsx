import { type CSSProperties, type ReactNode, useId } from 'react';
import { formatDay, formatPeriod } from '../lib/format';
import {
  type GenerationRun,
  type RoundProgress,
  type SummaryStatus,
  remainingPeriods,
  roundProgress,
  roundsOf,
} from '../lib/generation';
import { type Period, type PeriodLevel, type PeriodTree, periodsAt } from '../lib/periods';
import type { PeriodSummary, TimelineLabels } from '../types';
import { Close, Retry } from './icons';

/** A level's own word for one period or for several. */
function levelWord(level: PeriodLevel, count: number, labels: TimelineLabels): string {
  return level === 'custom' || count === 1 ? labels.levels[level] : labels.levelsPlural[level];
}

/** "3 months", "1 quarter". */
function counted(count: number, level: PeriodLevel, labels: TimelineLabels): string {
  return `${count} ${levelWord(level, count, labels).toLowerCase()}`;
}

function listed(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]!}`;
}

const summaries = (count: number) => (count === 1 ? '1 summary' : `${count} summaries`);

/** "from 1 Jan 2026 to 6 Dec 2026": the days of the range that can hold anything. */
function spanText(tree: PeriodTree, locale: string | undefined): string {
  const finest = periodsAt(tree, tree.levels[0]!);
  const lastDay = finest[finest.length - 1]?.endDay ?? tree.endDay;
  return `from ${formatDay(tree.startDay, { locale })} to ${formatDay(lastDay, { locale })}`;
}

/** What is said aloud while a generation runs. It changes when a round ends, not with every summary. */
export function runAnnouncement(tree: PeriodTree, run: GenerationRun, labels: TimelineLabels): string {
  if (run.phase !== 'running') return '';
  const rounds = roundProgress(roundsOf(tree, run.periods), run.arrived);
  const name = (round: RoundProgress) => levelWord(round.level, round.total, labels).toLowerCase();
  const at = rounds.findIndex((round) => round.state !== 'done');
  const active = rounds[at];
  if (!active) return '';
  if (active.level === 'custom') return 'Generating the summary.';
  if (at === 0) {
    const first = rounds.length > 1 ? ` The ${name(active)} ${active.total === 1 ? 'comes' : 'come'} first.` : '';
    return `Generating ${summaries(run.periods.length)}.${first}`;
  }
  const before = rounds[at - 1]!;
  return `The ${name(before)} ${before.total === 1 ? 'is' : 'are'} done. Generating ${counted(active.total, active.level, labels)}.`;
}

type CellState = 'done' | 'todo' | 'gap';

interface PlanRow {
  level: PeriodLevel;
  label: string;
  count: string;
  state: RoundProgress['state'] | null;
  cells: { id: string; start: number; span: number; state: CellState }[];
}

/**
 * The range as its levels, one row each, every period a cell over the months
 * it covers, so a quarter sits under its three months. It is what a generation
 * will write, and then how far it has come.
 */
function Plan({ rows, columns, label }: { rows: PlanRow[]; columns: number; label: string }) {
  return (
    <ol className="strata-plan" aria-label={label} style={{ '--columns': columns } as CSSProperties}>
      {rows.map((row) => (
        <li key={row.level} data-state={row.state ?? undefined} aria-current={row.state === 'active' ? 'step' : undefined}>
          <span className="strata-plan-label">{row.label}</span>
          <span className="strata-plan-cells" aria-hidden="true">
            {row.cells.map((cell) => (
              <span
                key={cell.id}
                data-state={cell.state}
                style={{ gridColumn: `${cell.start + 1} / span ${cell.span}` }}
              />
            ))}
          </span>
          {row.count ? <span className="strata-plan-count">{row.count}</span> : null}
        </li>
      ))}
    </ol>
  );
}

/** The rows of a plan: `asked` are the periods to be written, with how far each round has come when one is running. */
function planRows(
  tree: PeriodTree,
  asked: readonly Period[],
  statusOf: (period: Period) => SummaryStatus,
  labels: TimelineLabels,
  progress: RoundProgress[] | null,
): { rows: PlanRow[]; columns: number } {
  const months = periodsAt(tree, 'month');
  const wanted = new Set(asked.map((period) => period.id));
  const rows: PlanRow[] = [];
  for (const round of roundsOf(tree, asked)) {
    if (round.level === 'custom') continue;
    const reached = progress?.find((item) => item.level === round.level) ?? null;
    rows.push({
      level: round.level,
      label: reached
        ? levelWord(round.level, round.periods.length, labels)
        : counted(round.periods.length, round.level, labels),
      count: reached ? `${reached.done} of ${reached.total}` : '',
      state: reached?.state ?? null,
      cells: periodsAt(tree, round.level).map((period) => {
        const status = statusOf(period);
        // A period with nothing in it is a gap; one already written is done; one asked for is still to do.
        const state: CellState =
          status === 'empty' ? 'gap' : status === 'ready' ? 'done' : wanted.has(period.id) ? 'todo' : 'gap';
        return {
          id: period.id,
          start: Math.max(months.findIndex((month) => month.startDay >= period.startDay), 0),
          span: period.monthCount,
          state,
        };
      }),
    });
  }
  return { rows, columns: Math.max(months.length, 1) };
}

interface GuidedStartProps {
  tree: PeriodTree;
  /** The periods a generation would write. */
  missing: Period[];
  statusOf(period: Period): SummaryStatus;
  /** The approximate wait, in words. */
  wait: string;
  labels: TimelineLabels;
  locale: string | undefined;
  onGenerate(): void;
}

/**
 * A range with something to summarise and nothing written yet. It says what
 * generating will write, in numbers, how long that takes, and waits to be asked.
 */
export function GuidedStart({ tree, missing, statusOf, wait, labels, locale, onGenerate }: GuidedStartProps) {
  const headingId = useId();
  const failed = missing.filter((period) => statusOf(period) === 'generation-failed').length;
  const custom = tree.levels[0] === 'custom' ? periodsAt(tree, 'custom')[0] : undefined;

  if (custom) {
    const name = formatPeriod(custom, { locale });
    const days = custom.endDay - custom.startDay + 1;
    return (
      <section className="strata-stage" data-stage="start" aria-labelledby={headingId}>
        <div className="strata-stage-body">
          <h2 id={headingId}>
            {failed ? 'The summary for these dates could not be generated' : 'No summary for these dates yet'}
          </h2>
          <p>
            One summary will be written for exactly <strong>{name}</strong>, {days === 1 ? '1 day' : `${days} days`}. It
            takes {wait}.
          </p>
          <div className="strata-stage-actions">
            <button type="button" className="strata-button" data-variant="primary" data-focus="stage" onClick={onGenerate}>
              Generate summary for {name}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const rounds = roundsOf(tree, missing);
  const { rows, columns } = planRows(tree, missing, statusOf, labels, null);
  const word = (level: PeriodLevel, count: number) => levelWord(level, count, labels).toLowerCase();
  const first = rounds[0];
  const later = rounds.slice(1).map((round) => word(round.level, round.periods.length));

  return (
    <section className="strata-stage" data-stage="start" aria-labelledby={headingId}>
      <div className="strata-stage-body">
        <h2 id={headingId}>No summaries for this range yet</h2>
        <p>
          There is something to read {spanText(tree, locale)}, and nothing has been written from it yet. Generating writes{' '}
          <strong>{summaries(missing.length)}</strong>
          {first && later.length > 0
            ? `: the ${word(first.level, first.periods.length)} first, then the ${listed(later)} built from them.`
            : '.'}
        </p>
        {failed > 0 ? <p>{summaries(failed)} could not be generated on an earlier attempt.</p> : null}
        <Plan rows={rows} columns={columns} label="What will be generated" />
        <div className="strata-stage-actions">
          <button type="button" className="strata-button" data-variant="primary" data-focus="stage" onClick={onGenerate}>
            Generate summaries
          </button>
          <span className="strata-stage-wait">Takes {wait}.</span>
        </div>
      </div>
    </section>
  );
}

interface RangeEmptyProps {
  tree: PeriodTree;
  locale: string | undefined;
  /** An action or a line of the host's own. */
  action: ReactNode;
}

/** A range with nothing in it to summarise. The toolbar is still there to choose another. */
export function RangeEmpty({ tree, locale, action }: RangeEmptyProps) {
  const headingId = useId();
  return (
    <section className="strata-stage" data-stage="empty" aria-labelledby={headingId}>
      <div className="strata-stage-body">
        <div className="strata-empty-mark" data-large aria-hidden="true">
          <span />
          <span />
          <span data-gap />
          <span />
          <span />
        </div>
        <h2 id={headingId} tabIndex={-1} data-focus="stage">
          Nothing to summarise yet
        </h2>
        <p>
          Nothing has been recorded {spanText(tree, locale)}, so there is nothing to summarise for this range. Choose
          another range, or come back when there is something to read.
        </p>
        {action ? <div className="strata-stage-actions">{action}</div> : null}
      </div>
    </section>
  );
}

interface MissingNoticeProps {
  tree: PeriodTree;
  missing: Period[];
  labels: TimelineLabels;
  /** Absent when the host does not generate: the notice then only says what is missing. */
  onGenerate: (() => void) | undefined;
}

/** A range that is partly generated: what is missing, by level, and the offer to write it. */
export function MissingNotice({ tree, missing, labels, onGenerate }: MissingNoticeProps) {
  const parts = roundsOf(tree, missing).map((round) => counted(round.periods.length, round.level, labels));
  const one = missing.length === 1;
  return (
    <div className="strata-notice" role="group" aria-label="Missing summaries">
      <p>
        <strong>
          {summaries(missing.length)} {one ? 'has' : 'have'} not been generated.
        </strong>{' '}
        <span>
          {listed(parts)} {one ? 'is' : 'are'} missing from this range.
        </span>
      </p>
      {onGenerate ? (
        <button type="button" className="strata-button" data-variant="primary" data-focus="notice" onClick={onGenerate}>
          Generate the rest
        </button>
      ) : null}
    </div>
  );
}

interface GenerationPanelProps {
  tree: PeriodTree;
  run: GenerationRun;
  statusOf(period: Period): SummaryStatus;
  /** What the host has returned for a period. */
  summaryOf(id: string): PeriodSummary | undefined;
  /** The approximate wait for what is still to come, in words. */
  wait: string;
  labels: TimelineLabels;
  locale: string | undefined;
  onCancel(): void;
  onRetry(): void;
  onDismiss(): void;
}

/**
 * A generation as it happens, in the place of the full summary: each round in
 * the order it is written, with its count, and a way to stop. When it fails it
 * says what was kept and offers the rest again.
 */
export function GenerationPanel({
  tree,
  run,
  statusOf,
  summaryOf,
  wait,
  labels,
  locale,
  onCancel,
  onRetry,
  onDismiss,
}: GenerationPanelProps) {
  const headingId = useId();
  const total = run.periods.length;
  const done = run.arrived.size;
  const rest = remainingPeriods(run);
  const single = run.periods[0]?.level === 'custom' ? run.periods[0] : null;
  const failed = run.phase === 'failed';
  const progress = roundProgress(roundsOf(tree, run.periods), run.arrived);
  const { rows, columns } = planRows(tree, run.periods, statusOf, labels, progress);
  const name = single ? formatPeriod(single, { locale }) : '';
  // What has been written, the latest first, each with the line it opens on.
  const written = [...run.arrived].reverse().flatMap((id) => tree.byId.get(id) ?? []);

  return (
    <section
      className="strata-detail strata-generation"
      data-open
      data-phase={run.phase}
      aria-labelledby={headingId}
      tabIndex={-1}
      data-focus="generation"
    >
      <header className="strata-detail-head">
        <div className="strata-detail-title">
          <h2 id={headingId}>
            {failed ? 'Generation stopped' : single ? 'Generating summary' : 'Generating summaries'}
          </h2>
        </div>
        <p className="strata-when">
          {single ? <span>{name}</span> : <span>{done} of {total} written</span>}
          {!failed ? <span>{single ? `Takes ${wait}` : `${wait} to go`}</span> : null}
        </p>
        {!failed ? (
          <button type="button" className="strata-button strata-detail-action" onClick={onCancel}>
            <Close />
            Cancel
          </button>
        ) : null}
      </header>
      {single ? null : (
        <progress className="strata-progress" max={total} value={done} aria-label="Summaries written" />
      )}

      <div className="strata-detail-body strata-generation-body" role="group" aria-label="Generation details" tabIndex={0}>
        {failed ? (
          <div className="strata-problem" role="alert">
            <h3>
              {done === 0
                ? single
                  ? `The summary for ${name} was not written`
                  : 'No summaries were written'
                : `${summaries(rest.length)} ${rest.length === 1 ? 'was' : 'were'} not written`}
            </h3>
            <p>
              {run.error.message}{' '}
              {done > 0
                ? `The ${done === 1 ? 'summary' : `${done} summaries`} that arrived ${done === 1 ? 'has' : 'have'} been kept.`
                : 'Nothing was changed.'}
            </p>
            <div className="strata-empty-actions">
              <button type="button" className="strata-button" data-variant="primary" data-focus="retry" onClick={onRetry}>
                <Retry />
                Try again
              </button>
              <button type="button" className="strata-button" onClick={onDismiss}>
                {done > 0 ? 'Keep what arrived' : 'Not now'}
              </button>
            </div>
          </div>
        ) : null}

        {single ? (
          failed ? null : (
            <div className="strata-reading">
              <h3 className="strata-pending-title">Writing the summary for {name}</h3>
              <div className="strata-skeleton" aria-hidden="true">
                {[96, 100, 91, 97, 62, 0, 99, 94, 88, 41].map((line, index) =>
                  line === 0 ? <span key={index} data-gap /> : <span key={index} style={{ width: `${line}%` }} />,
                )}
              </div>
            </div>
          )
        ) : (
          <div className="strata-generation-rounds">
            <div className="strata-generation-plan">
              <Plan rows={rows} columns={columns} label="Rounds" />
              {!failed ? (
                <p className="strata-generation-note">
                  Each card fills in as its summary is written. Cancelling keeps what has arrived.
                </p>
              ) : null}
            </div>
            {written.length > 0 ? (
              <section className="strata-measure strata-written">
                <h4>Written so far</h4>
                <ol>
                  {written.map((period) => {
                    const summary = summaryOf(period.id);
                    return (
                      <li key={period.id}>
                        <span className="strata-child-name">{formatPeriod(period, { locale })}</span>
                        <span className="strata-child-headline">
                          {statusOf(period) === 'ready' ? (summary?.headline ?? 'Summary ready') : 'Nothing recorded'}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
