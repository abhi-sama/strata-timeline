import { useId } from 'react';
import type { Summaries } from '../hooks';
import { formatDay, formatDayRange, formatPeriod } from '../lib/format';
import { MONTHS_PER_LEVEL, type Period, type PeriodTree, ancestorsOf, childrenOf, periodsAt } from '../lib/periods';
import { panelTitle } from '../panels';
import type { PanelContext, TimelineLabels, TimelinePanel } from '../types';
import { TonePill } from './Sentiment';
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
  onToggle(open: boolean): void;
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
  onToggle,
  onSelect,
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
  const sentiment = context && showMeasures ? context.summary.metrics?.sentiment : undefined;
  const hasChildren = children.length > 0 && childLevel && childLevel !== 'custom';

  return (
    <article
      className="strata-detail"
      data-open={open || undefined}
      aria-labelledby={headingId}
      aria-busy={status === 'loading' || undefined}
    >
      <header className="strata-detail-head">
        <div className="strata-detail-title">
          <h2 id={headingId}>{name}</h2>
          {sentiment ? <TonePill sentiment={sentiment} labels={labels} /> : null}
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
                {below.length > 0 ? (
                  <div className="strata-below">
                    <Panels panels={below} context={context} />
                  </div>
                ) : null}
              </>
            ) : null}

            {status === 'loading' ? (
              <>
                <h3 className="strata-pending-title">Summarising {name}</h3>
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
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
