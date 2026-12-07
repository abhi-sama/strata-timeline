import { type MouseEvent, type ReactNode, memo, useId, useLayoutEffect, useRef, useState } from 'react';
import type { SummaryStatus } from '../hooks';
import { formatDay, formatNumber, formatPeriodTitle } from '../lib/format';
import { STATUS_SPOKEN } from '../lib/generation';
import { MONTHS_PER_LEVEL, type Period } from '../lib/periods';
import { bandsOf } from '../lib/sentiment';
import { CARD_ITEM_LIMIT } from '../panels';
import type { Figure, PeriodSummary, TimelineLabels } from '../types';
import { Distribution, TonePill, toneOf } from './Sentiment';
import { Sparkline } from './Sparkline';
import { FIGURE_ICONS, Retry } from './icons';

interface PeriodCardProps {
  period: Period;
  summary: PeriodSummary | undefined;
  status: SummaryStatus;
  selected: boolean;
  /** The card that takes focus when the reader tabs into the row. */
  tabbable: boolean;
  showMeasures: boolean;
  labels: TimelineLabels;
  locale: string | undefined;
  onSelect(period: Period): void;
  /** Asks again for a summary that could not be loaded. */
  onRetry(): void;
  /** Asks for this period to be generated again. Absent when the host does not generate. */
  onGenerate: ((period: Period) => void) | undefined;
}


const isBusy = (status: SummaryStatus) => status === 'loading' || status === 'generating';

function figureIcon(icon: Figure['icon']): ReactNode {
  if (typeof icon === 'string' && icon in FIGURE_ICONS) return FIGURE_ICONS[icon as keyof typeof FIGURE_ICONS];
  return icon ?? null;
}

/** The lines of a summary still on their way, in the shape of the text that will replace them. `still` is a summary nobody has asked for yet. */
function Skeleton({ still }: { still?: boolean }) {
  return (
    <div className="strata-skeleton" data-still={still || undefined} aria-hidden="true">
      {[52, 0, 96, 100, 91, 97, 62].map((line, index) =>
        line === 0 ? <span key={index} data-gap /> : <span key={index} style={{ width: `${line}%` }} />,
      )}
    </div>
  );
}

function CardSummary({
  children,
  headline,
  periodName,
  scrollable,
  tabbable,
}: {
  children: ReactNode;
  headline: string | undefined;
  periodName: string;
  scrollable: boolean;
  tabbable: boolean;
}) {
  const textRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const text = textRef.current;
    if (!text) return;
    if (!scrollable) {
      text.scrollTop = 0;
      return;
    }

    const updateScrollEdges = () => {
      const { scrollTop, scrollHeight, clientHeight } = text;
      const maxScroll = scrollHeight - clientHeight;
      // The heights are rounded, while scrollTop can be fractional or overshoot during a bounce.
      text.toggleAttribute('data-more-above', maxScroll > 0 && scrollTop > 0);
      text.toggleAttribute('data-more-below', maxScroll > 0 && maxScroll - Math.max(0, scrollTop) > 0.5);
    };

    updateScrollEdges();
    text.addEventListener('scroll', updateScrollEdges, { passive: true });
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(text);
    if (text.firstElementChild) observer.observe(text.firstElementChild);

    return () => {
      observer.disconnect();
      text.removeEventListener('scroll', updateScrollEdges);
      text.removeAttribute('data-more-above');
      text.removeAttribute('data-more-below');
    };
  }, [scrollable]);

  return (
    <div className="strata-card-words">
      {headline ? <p className="strata-card-headline">{headline}</p> : null}
      <div
        ref={textRef}
        className="strata-card-text"
        data-card-scroll={scrollable || undefined}
        role={scrollable ? 'group' : undefined}
        aria-label={scrollable ? `Summary for ${periodName}` : undefined}
        tabIndex={scrollable ? (tabbable ? 0 : -1) : undefined}
      >
        <div><div>{children}</div></div>
      </div>
    </div>
  );
}

/**
 * One period in the row: what it was called, how it felt, what happened, and
 * the measures behind that. Every state of a summary is drawn here, so a row
 * can hold periods that are ready beside ones still loading.
 */
export const PeriodCard = memo(function PeriodCard({
  period,
  summary,
  status,
  selected,
  tabbable,
  showMeasures,
  labels,
  locale,
  onSelect,
  onRetry,
  onGenerate,
}: PeriodCardProps) {
  const titleId = useId();
  // A summary that arrives while its card is on screen is brought in; one that was already there is not.
  const [seen, setSeen] = useState({ status, arrived: false });
  if (seen.status !== status) setSeen({ status, arrived: status === 'ready' && isBusy(seen.status) });
  const format = { locale };
  const periodName = formatPeriodTitle(period, format);
  const levelName = labels.levels[period.level];
  const metrics = status === 'ready' && showMeasures ? summary?.metrics : undefined;
  const sentiment = metrics?.sentiment;
  const bands = bandsOf(sentiment?.distribution);
  const stats = metrics?.stats?.slice(0, CARD_ITEM_LIMIT) ?? [];
  const themes = metrics?.themes?.slice(0, CARD_ITEM_LIMIT) ?? [];
  const curve = metrics?.trend?.points ?? metrics?.series?.points.map((point) => point.value) ?? [];
  const curveLabel = metrics?.trend?.label ?? metrics?.series?.label;
  const paragraphs = summary?.summary ? summary.summary.split(/\n{2,}/).filter(Boolean) : [];
  const unitMonths = period.level === 'custom' || period.level === 'month' ? 0 : MONTHS_PER_LEVEL[period.level];

  // A click anywhere on the card selects it; controls inside the card keep their own click.
  const handleClick = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button, a, input, .strata-card-text[data-card-scroll]')) return;
    onSelect(period);
  };

  return (
    <article
      className="strata-card"
      data-period={period.id}
      data-status={status}
      data-selected={selected || undefined}
      data-arrived={seen.arrived || undefined}
      data-tone={sentiment ? toneOf(sentiment) : undefined}
      aria-labelledby={titleId}
      aria-busy={isBusy(status) || undefined}
      onClick={handleClick}
    >
      <header className="strata-card-head">
        <h3>
          <button
            type="button"
            id={titleId}
            className="strata-card-title"
            tabIndex={tabbable ? 0 : -1}
            aria-current={selected ? 'true' : undefined}
            onClick={() => onSelect(period)}
          >
            {periodName}
            <span className="strata-sr-only">
              , {levelName.toLowerCase()}
              {STATUS_SPOKEN[status]}
            </span>
          </button>
        </h3>
        {period.partial ? (
          <span className="strata-badge" title={`Through ${formatDay(period.endDay, format)}`}>
            In progress
          </span>
        ) : period.clipped ? (
          <span className="strata-badge" data-quiet>
            {period.monthCount} of {unitMonths} months
          </span>
        ) : null}
      </header>

      {status === 'ready' && summary ? (
        <>
          {sentiment ? <TonePill sentiment={sentiment} labels={labels} /> : null}
          <div className="strata-card-body">
            <CardSummary
              headline={summary.headline}
              periodName={periodName}
              scrollable={selected && paragraphs.length > 0}
              tabbable={tabbable}
            >
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </CardSummary>
            {bands.length > 0 || stats.length > 0 || themes.length > 0 ? (
              <div className="strata-card-measures">
                {bands.length > 0 ? <Distribution bands={bands} /> : null}
                {stats.length > 0 ? (
                  <dl className="strata-counts">
                    {stats.map((stat) => (
                      <div key={stat.label}>
                        {figureIcon(stat.icon)}
                        <dd>{formatNumber(stat.value, locale)}</dd>
                        <dt>{stat.label}</dt>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {themes.length > 0 ? (
                  <div className="strata-card-themes">
                    <h4>Key themes</h4>
                    <ul className="strata-chips">
                      {themes.map((theme) => (
                        <li key={theme.label}>{theme.label}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          {curve.length > 1 ? <Sparkline values={curve} label={curveLabel} /> : null}
        </>
      ) : null}

      {isBusy(status) ? (
        <>
          <p className="strata-card-state">{status === 'generating' ? 'Generating…' : 'Summarising…'}</p>
          <Skeleton />
        </>
      ) : null}

      {status === 'not-generated' ? (
        <>
          <p className="strata-card-state">Not generated yet</p>
          <Skeleton still />
        </>
      ) : null}

      {status === 'empty' ? (
        <div className="strata-card-empty">
          <div className="strata-empty-mark" aria-hidden="true">
            <span />
            <span />
            <span data-gap />
            <span />
            <span />
          </div>
          <p className="strata-card-headline">Nothing recorded</p>
          <div className="strata-card-text">
            <div>
              <p>{paragraphs[0] ?? `There is no data for this ${levelName.toLowerCase()}, so there is nothing to summarise.`}</p>
            </div>
          </div>
        </div>
      ) : null}

      {status === 'failed' ? (
        <div className="strata-card-failed">
          <p className="strata-card-headline">This summary could not be loaded</p>
          <button type="button" className="strata-button" onClick={onRetry}>
            <Retry />
            Try again
          </button>
        </div>
      ) : null}

      {status === 'generation-failed' ? (
        <div className="strata-card-failed">
          <p className="strata-card-headline">This summary could not be generated</p>
          {onGenerate ? (
            <button type="button" className="strata-button" onClick={() => onGenerate(period)}>
              <Retry />
              Try again
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
});
