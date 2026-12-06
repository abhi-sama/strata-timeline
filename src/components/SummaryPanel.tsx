import { useId } from 'react';
import type { Summaries } from '../hooks';
import { formatDay, formatDayRange, formatPeriod } from '../lib/format';
import {
  MONTHS_PER_LEVEL,
  type Period,
  type PeriodTree,
  ancestorsOf,
  childrenOf,
  neighboursOf,
  periodsAt,
} from '../lib/periods';
import { panelTitle } from '../panels';
import type { PanelContext, TimelineLabels, TimelinePanel } from '../types';
import { ChevronLeft, ChevronRight, Retry } from './icons';

interface SummaryPanelProps {
  tree: PeriodTree;
  period: Period;
  summaries: Summaries;
  panels: TimelinePanel[];
  labels: TimelineLabels;
  locale: string | undefined;
  showMeasures: boolean;
  onSelect(period: Period): void;
}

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
            {title ? <h3>{title}</h3> : null}
            {panel.render(context)}
          </section>
        );
      })}
    </>
  );
}

/** The selected period: where it sits, what happened in it, and what it was built from. */
export function SummaryPanel({
  tree,
  period,
  summaries,
  panels,
  labels,
  locale,
  showMeasures,
  onSelect,
}: SummaryPanelProps) {
  const headingId = useId();
  const format = { locale };
  const summary = summaries.get(period.id);
  const status = summaries.statusOf(period);
  const ancestors = ancestorsOf(tree, period.id).reverse();
  const children = childrenOf(tree, period.id);
  const { previous, next } = neighboursOf(tree, period.id);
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

  return (
    <article className="strata-summary" aria-labelledby={headingId} aria-busy={status === 'loading'}>
      <nav className="strata-trail" aria-label="Position in the timeline">
        {period.level !== 'custom' ? (
          <div className="strata-stepper">
            <button
              type="button"
              className="strata-icon-button"
              aria-label={`Previous ${levelName.toLowerCase()}`}
              disabled={!previous}
              onClick={() => previous && onSelect(previous)}
            >
              <ChevronLeft />
            </button>
            <button
              type="button"
              className="strata-icon-button"
              aria-label={`Next ${levelName.toLowerCase()}`}
              disabled={!next}
              onClick={() => next && onSelect(next)}
            >
              <ChevronRight />
            </button>
          </div>
        ) : null}
        <ol className="strata-crumbs">
          {ancestors.map((ancestor) => (
            <li key={ancestor.id}>
              <button type="button" className="strata-crumb" onClick={() => onSelect(ancestor)}>
                {formatPeriod(ancestor, format)}
              </button>
            </li>
          ))}
          <li aria-current="true" className="strata-crumb-current">
            {name}
          </li>
        </ol>
        <p className="strata-when">
          <span>{levelName}</span>
          {period.level !== 'custom' ? <span>{formatDayRange(period.startDay, period.endDay, format)}</span> : null}
          {period.partial ? (
            <span className="strata-chip">In progress, through {formatDay(period.endDay, format)}</span>
          ) : null}
          {period.clipped ? (
            <span className="strata-chip" data-quiet>
              Partial: {period.monthCount} of {unitMonths} months in range
            </span>
          ) : null}
        </p>
      </nav>

      <div className="strata-summary-body" key={period.id} data-aside={aside.length > 0 || undefined}>
        <div className="strata-reading">
          {context ? (
            <>
              <h2 id={headingId}>{context.summary.headline ?? name}</h2>
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
              {below.length > 0 ? (
                <div className="strata-below">
                  <Panels panels={below} context={context} />
                </div>
              ) : null}
            </>
          ) : null}

          {status === 'loading' ? (
            <>
              <h2 id={headingId} className="strata-pending-title">
                Summarising {name}
              </h2>
              <div className="strata-skeleton" aria-hidden="true">
                {[96, 100, 91, 97, 62, 0, 99, 94, 88, 41].map((line, index) =>
                  line === 0 ? <span key={index} data-gap /> : <span key={index} style={{ width: `${line}%` }} />,
                )}
              </div>
            </>
          ) : null}

          {status === 'failed' ? (
            <div className="strata-problem" role="alert">
              <h2 id={headingId}>The summary for {name} could not be loaded</h2>
              <p>{summaries.error?.message ?? 'The request failed.'} Nothing was changed. Try again in a moment.</p>
              <button type="button" className="strata-button" data-variant="primary" onClick={summaries.retry}>
                <Retry />
                Try again
              </button>
            </div>
          ) : null}

          {status === 'empty' ? (
            <div className="strata-empty">
              <div className="strata-empty-mark" aria-hidden="true">
                <span />
                <span />
                <span data-gap />
                <span />
                <span />
              </div>
              <h2 id={headingId}>Nothing recorded in {name}</h2>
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

          {children.length > 0 && childLevel && childLevel !== 'custom' ? (
            <section className="strata-built-from">
              <h3>
                Built from {children.length} {labels.levelsPlural[childLevel].toLowerCase()}
              </h3>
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
                            : childStatus === 'loading'
                              ? 'Summarising…'
                              : childStatus === 'failed'
                                ? 'Could not be loaded'
                                : 'Nothing recorded'}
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

        {context && aside.length > 0 ? (
          <div className="strata-measures">
            <Panels panels={aside} context={context} />
          </div>
        ) : null}
      </div>
    </article>
  );
}
