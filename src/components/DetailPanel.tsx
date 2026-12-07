import { useId } from 'react';
import type { Summaries, SummaryStatus } from '../hooks';
import { formatDay, formatDayRange, formatPeriod } from '../lib/format';
import { MONTHS_PER_LEVEL, type Period, type PeriodTree, ancestorsOf, childrenOf, periodsAt } from '../lib/periods';
import { panelTitle } from '../panels';
import type { PanelContext, TimelineLabels, TimelinePanel } from '../types';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Retry } from './icons';

interface DetailPanelProps {
  tree: PeriodTree;
  period: Period;
  summaries: Summaries;
  panels: TimelinePanel[];
  labels: TimelineLabels;
  locale: string | undefined;
  showMeasures: boolean;
  open: boolean;
  /** How many summaries of the range have something to summarise and have not been generated. */
  missingCount: number;
  onToggle(open: boolean): void;
  onSelect(period: Period): void;
  /** Generates every missing summary of the range. Absent when the host does not generate. */
  onGenerateMissing: (() => void) | undefined;
  /** Generates these periods again. Absent when the host does not generate. */
  onGenerate: ((periods: Period[]) => void) | undefined;
}

const CHILD_STATE: Record<Exclude<SummaryStatus, 'ready'>, string> = {
  loading: 'Summarising…',
  empty: 'Nothing recorded',
  failed: 'Could not be loaded',
  'not-generated': 'Not generated yet',
  generating: 'Generating…',
  'generation-failed': 'Could not be generated',
};

/** The nearest periods at the same level, either side, that are not empty. */
function nearestWithData(tree: PeriodTree, period: Period, summaries: Summaries) {
  const siblings = periodsAt(tree, period.level);
  const at = siblings.findIndex((sibling) => sibling.id === period.id);
  const hasData = (candidate: Period) => summaries.statusOf(candidate) !== 'empty';
  return {
    earlier: siblings.slice(0, at).reverse().find(hasData) ?? null,
    later: siblings.slice(at + 1).find(hasData) ?? null,
  };
}

function Panels({ panels, context }: { panels: TimelinePanel[]; context: PanelContext }) {
  return (
    <>
      {panels.map((panel) => {
        const title = panelTitle(panel, context);
        return (
          <section key={panel.id} className="strata-measure" data-panel={panel.id}>
            {title ? <h4>{title}</h4> : null}
            {panel.render(context)}
          </section>
        );
      })}
    </>
  );
}

/**
 * The selected period in full: its whole summary, the measures behind it, the
 * periods it belongs to and the periods it was built from. It sits under the
 * cards and scrolls on its own, so reading it never leaves the view.
 */
export function DetailPanel({
  tree,
  period,
  summaries,
  panels,
  labels,
  locale,
  showMeasures,
  open,
  missingCount,
  onToggle,
  onSelect,
  onGenerateMissing,
  onGenerate,
}: DetailPanelProps) {
  const headingId = useId();
  const bodyId = useId();
  const format = { locale };
  const summary = summaries.get(period.id);
  const status = summaries.statusOf(period);
  const ancestors = ancestorsOf(tree, period.id);
  const children = childrenOf(tree, period.id);
  const name = formatPeriod(period, format);
  const levelName = labels.levels[period.level];
  const paragraphs = summary?.summary ? summary.summary.split(/\n{2,}/).filter(Boolean) : [];
  const childLevel = children[0]?.level;

  const context: PanelContext | null =
    status === 'ready' && summary ? { period, summary, tree, labels, locale, selectPeriod: onSelect } : null;
  const shown = context && showMeasures ? panels.filter((panel) => panel.when?.(context) ?? true) : [];
  const aside = shown.filter((panel) => (panel.placement ?? 'aside') === 'aside');
  const below = shown.filter((panel) => panel.placement === 'below');
  const nearest = status === 'empty' ? nearestWithData(tree, period, summaries) : null;
  const unitMonths = period.level === 'custom' || period.level === 'month' ? 0 : MONTHS_PER_LEVEL[period.level];
  const hasChildren = children.length > 0 && childLevel && childLevel !== 'custom';
  const busy = status === 'loading' || status === 'generating';
  // One summary for exactly these dates can be written again on request.
  const canRegenerate = period.level === 'custom' && status === 'ready' && onGenerate !== undefined;

  return (
    <article
      className="strata-detail"
      data-open={open || undefined}
      aria-labelledby={headingId}
      aria-busy={busy || undefined}
    >
      <header className="strata-detail-head">
        <div className="strata-detail-title">
          <h2 id={headingId}>{name}</h2>
          {!open && context?.summary.headline ? (
            <p className="strata-detail-teaser">{context.summary.headline}</p>
          ) : null}
        </div>
        <p className="strata-when">
          <span>{levelName}</span>
          {period.level !== 'custom' ? <span>{formatDayRange(period.startDay, period.endDay, format)}</span> : null}
          {period.partial ? (
            <span className="strata-badge">
              In progress<span className="strata-when-through">, through {formatDay(period.endDay, format)}</span>
            </span>
          ) : null}
          {period.clipped ? (
            <span className="strata-badge" data-quiet>
              Partial: {period.monthCount} of {unitMonths} months in range
            </span>
          ) : null}
        </p>
        {ancestors.length > 0 ? (
          <nav className="strata-crumbs" aria-label="Part of">
            <span className="strata-crumbs-label">Part of</span>
            <ol>
              {ancestors.map((ancestor) => (
                <li key={ancestor.id}>
                  <button type="button" className="strata-crumb" onClick={() => onSelect(ancestor)}>
                    {formatPeriod(ancestor, format)}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        {canRegenerate ? (
          <button type="button" className="strata-button strata-detail-action" onClick={() => onGenerate([period])}>
            <Retry />
            Regenerate
          </button>
        ) : null}
        <button
          type="button"
          className="strata-icon-button strata-detail-toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={open ? 'Hide the full summary' : 'Show the full summary'}
          onClick={() => onToggle(!open)}
        >
          {open ? <ChevronDown /> : <ChevronUp />}
        </button>
      </header>

      {open ? (
        <div
          className="strata-detail-body"
          id={bodyId}
          key={period.id}
          // A region that scrolls has to be reachable without a pointer.
          tabIndex={0}
          role="group"
          aria-label={`Full summary of ${name}`}
          data-aside={aside.length > 0 || hasChildren || undefined}
        >
          <div className="strata-reading">
            {context ? (
              <>
                {context.summary.headline ? <h3>{context.summary.headline}</h3> : null}
                <div className="strata-reading-text">
                  {paragraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
                {shown.length === 0 && !hasChildren ? (
                  <p className="strata-detail-note">No additional details for this period.</p>
                ) : null}
                {below.length > 0 ? (
                  <div className="strata-below">
                    <Panels panels={below} context={context} />
                  </div>
                ) : null}
              </>
            ) : null}

            {busy ? (
              <>
                <h3 className="strata-pending-title">
                  {status === 'generating' ? 'Generating' : 'Summarising'} {name}
                </h3>
                <div className="strata-skeleton" aria-hidden="true">
                  {[96, 100, 91, 97, 62, 0, 99, 94, 88, 41].map((line, index) =>
                    line === 0 ? <span key={index} data-gap /> : <span key={index} style={{ width: `${line}%` }} />,
                  )}
                </div>
              </>
            ) : null}

            {status === 'failed' ? (
              <div className="strata-problem" role="alert">
                <h3>The summary for {name} could not be loaded</h3>
                <p>{summaries.error?.message ?? 'The request failed.'} Nothing was changed. Try again in a moment.</p>
                <button type="button" className="strata-button" data-variant="primary" onClick={summaries.retry}>
                  <Retry />
                  Try again
                </button>
              </div>
            ) : null}

            {status === 'generation-failed' ? (
              <div className="strata-problem" role="alert">
                <h3>The summary for {name} could not be generated</h3>
                <p>Nothing was changed.{onGenerate ? ' Try again in a moment.' : ''}</p>
                {onGenerate ? (
                  <button type="button" className="strata-button" onClick={() => onGenerate([period])}>
                    <Retry />
                    Try again
                  </button>
                ) : null}
              </div>
            ) : null}

            {status === 'not-generated' ? (
              <div className="strata-empty">
                <h3>No summary for {name} yet</h3>
                <p>
                  There is something to summarise in this {levelName.toLowerCase()}, and its summary has not been
                  generated.
                  {missingCount > 1 ? ` It is one of ${missingCount} summaries missing from this range.` : ''}
                </p>
                {onGenerateMissing ? (
                  <div className="strata-empty-actions">
                    <button type="button" className="strata-button" onClick={onGenerateMissing}>
                      {missingCount > 1 ? 'Generate the rest' : 'Generate it'}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {status === 'empty' ? (
              <div className="strata-empty">
                <h3>Nothing recorded in {name}</h3>
                <p>
                  {paragraphs[0] ??
                    `There is no data for this ${levelName.toLowerCase()}, so there is nothing to summarise.`}
                </p>
                {nearest && (nearest.earlier || nearest.later) ? (
                  <div className="strata-empty-actions">
                    {nearest.earlier ? (
                      <button type="button" className="strata-button" onClick={() => onSelect(nearest.earlier!)}>
                        <ChevronLeft />
                        {formatPeriod(nearest.earlier, format)}
                      </button>
                    ) : null}
                    {nearest.later ? (
                      <button type="button" className="strata-button" onClick={() => onSelect(nearest.later!)}>
                        {formatPeriod(nearest.later, format)}
                        <ChevronRight />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {(context && aside.length > 0) || hasChildren ? (
            <div className="strata-measures">
              {context && aside.length > 0 ? <Panels panels={aside} context={context} /> : null}
              {hasChildren ? (
                <section className="strata-measure strata-built-from" data-panel="built-from">
                  <h4>
                    Built from {children.length} {labels.levelsPlural[childLevel].toLowerCase()}
                  </h4>
                  <ul>
                    {children.map((child) => {
                      const childSummary = summaries.get(child.id);
                      const childStatus = summaries.statusOf(child);
                      return (
                        <li key={child.id}>
                          <button type="button" className="strata-child" onClick={() => onSelect(child)}>
                            <span className="strata-child-name">{formatPeriod(child, format)}</span>
                            <span className="strata-child-headline" data-status={childStatus}>
                              {childStatus === 'ready'
                                ? (childSummary?.headline ?? 'Summary ready')
                                : CHILD_STATE[childStatus]}
                            </span>
                            <ChevronRight />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
