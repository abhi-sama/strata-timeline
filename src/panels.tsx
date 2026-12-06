import type { CSSProperties } from 'react';
import { SentimentRing, toneOf } from './components/Sentiment';
import { TrendDown, TrendFlat, TrendUp } from './components/icons';
import { formatNumber } from './lib/format';
import { bandsOf, signedScore, wholePercents } from './lib/sentiment';
import type { Figure, PanelContext, PeriodMetrics, TimelinePanel, Trend } from './types';

const TREND_WORD: Record<Trend, string> = { up: 'rising', down: 'falling', flat: 'steady' };
export const CARD_ITEM_LIMIT = 3;

function TrendMark({ trend }: { trend: Trend }) {
  return (
    <span className="strata-trend" data-trend={trend}>
      {trend === 'up' ? <TrendUp /> : trend === 'down' ? <TrendDown /> : <TrendFlat />}
      <span className="strata-sr-only">{TREND_WORD[trend]}</span>
    </span>
  );
}

function Change({ change }: { change: number }) {
  const percent = Math.round(Math.abs(change) * 100);
  const trend: Trend = percent === 0 ? 'flat' : change > 0 ? 'up' : 'down';
  return (
    <span className="strata-change" data-trend={trend}>
      <span aria-hidden="true">{trend === 'up' ? '+' : trend === 'down' ? '−' : '±'}</span>
      <span className="strata-sr-only">{trend === 'up' ? 'up ' : trend === 'down' ? 'down ' : 'no change, '}</span>
      {percent}%
    </span>
  );
}

function FigureList({ items, locale, large }: { items: Figure[]; locale: string | undefined; large?: boolean }) {
  return (
    <dl className="strata-figures" data-large={large || undefined}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>
            {formatNumber(item.value, locale)}
            {item.change !== undefined ? <Change change={item.change} /> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Headline counts. */
export const statsPanel: TimelinePanel = {
  id: 'stats',
  when: ({ summary }) => Boolean(summary.metrics?.stats?.length),
  render: ({ summary, locale }) => <FigureList items={summary.metrics!.stats!} locale={locale} large />,
};

/** Sentiment as a score in words and, when given, as a ring of its distribution with each band's share. */
export const sentimentPanel: TimelinePanel = {
  id: 'sentiment',
  title: 'Sentiment',
  when: ({ summary }) => Boolean(summary.metrics?.sentiment),
  render: ({ summary, labels }) => {
    const sentiment = summary.metrics!.sentiment!;
    const tone = toneOf(sentiment);
    const bands = bandsOf(sentiment.distribution);
    const percents = wholePercents(bands.map((band) => band.share));
    return (
      <div className="strata-sentiment" data-tone={tone}>
        {bands.length > 0 ? <SentimentRing sentiment={sentiment} /> : null}
        <div className="strata-sentiment-read">
          <p className="strata-sentiment-value">
            <strong>{signedScore(sentiment.score)}</strong>
            <span>{sentiment.label ?? labels.tones[tone]}</span>
          </p>
          {bands.length > 0 ? (
            <ul className="strata-dist-key">
              {bands.map((band, index) => (
                <li key={band.label}>
                  <span className="strata-swatch" aria-hidden="true" style={{ background: band.color }} />
                  <span className="strata-dist-label">{band.label}</span>{' '}
                  <span className="strata-dist-share">{percents[index]}%</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    );
  },
};

/** Volume over the period as columns. */
export const seriesPanel: TimelinePanel = {
  id: 'series',
  title: ({ summary }) => summary.metrics?.series?.label,
  when: ({ summary }) => Boolean(summary.metrics?.series?.points.length),
  render: ({ summary, locale }) => {
    const { points } = summary.metrics!.series!;
    const peak = Math.max(...points.map((point) => point.value), 1);
    const peakAt = points.findIndex((point) => point.value === peak);
    return (
      <ol className="strata-columns" data-sparse={points.length <= 6 || undefined}>
        {points.map((point, index) => (
          <li
            key={`${point.label}-${index}`}
            data-peak={index === peakAt || undefined}
            style={{ '--h': Math.max(point.value / peak, 0.015).toFixed(3) } as CSSProperties}
          >
            <span className="strata-column-value">{formatNumber(point.value, locale)}</span>
            <span className="strata-column-bar" aria-hidden="true" />
            <span className="strata-column-label">{point.label}</span>
          </li>
        ))}
      </ol>
    );
  },
};

function ThemeList({ themes }: { themes: NonNullable<PeriodMetrics['themes']> }) {
  return (
    <ul className="strata-bars" data-themes>
      {themes.map((theme) => (
        <li key={theme.label}>
          <span className="strata-bar-label">{theme.label}</span>
          {theme.share !== undefined ? <span className="strata-bar-value">{Math.round(theme.share * 100)}%</span> : null}
          {theme.trend ? <TrendMark trend={theme.trend} /> : null}
          {theme.share !== undefined ? (
            <span
              className="strata-bar"
              aria-hidden="true"
              style={{ '--share': `${Math.min(theme.share * 100, 100)}%` } as CSSProperties}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Key themes with their share and direction. */
export const themesPanel: TimelinePanel = {
  id: 'themes',
  title: 'Top themes',
  when: ({ summary }) => Boolean(summary.metrics?.themes?.length),
  render: ({ summary }) => <ThemeList themes={summary.metrics!.themes!} />,
};

function countChanges({ summary }: PanelContext) {
  return summary.metrics?.stats?.slice(0, CARD_ITEM_LIMIT).filter((stat) => stat.change !== undefined) ?? [];
}

const changesPanel: TimelinePanel = {
  id: 'changes',
  title: 'Change from previous period',
  when: (context) => countChanges(context).length > 0,
  render: (context) => (
    <dl className="strata-figures">
      {countChanges(context).map((stat) => (
        <div key={stat.label}>
          <dt>{stat.label}</dt>
          <dd><Change change={stat.change!} /></dd>
        </div>
      ))}
    </dl>
  ),
};

const additionalStatsPanel: TimelinePanel = {
  id: 'additional-stats',
  title: 'Additional counts',
  when: ({ summary }) => (summary.metrics?.stats?.length ?? 0) > CARD_ITEM_LIMIT,
  render: ({ summary, locale }) => (
    <FigureList items={summary.metrics!.stats!.slice(CARD_ITEM_LIMIT)} locale={locale} />
  ),
};

const additionalThemesPanel: TimelinePanel = {
  id: 'additional-themes',
  title: 'Additional themes',
  when: ({ summary }) => (summary.metrics?.themes?.length ?? 0) > CARD_ITEM_LIMIT,
  render: ({ summary }) => <ThemeList themes={summary.metrics!.themes!.slice(CARD_ITEM_LIMIT)} />,
};

/** Groups of labelled figures, each under its own title. */
export const figuresPanel: TimelinePanel = {
  id: 'figures',
  when: ({ summary }) => Boolean(summary.metrics?.figures?.length),
  render: ({ summary, locale }) => (
    <>
      {summary.metrics!.figures!.map((group) => (
        <div key={group.title} className="strata-measure-group">
          <h4>{group.title}</h4>
          <FigureList items={group.items} locale={locale} />
        </div>
      ))}
    </>
  ),
};

/** Ranked breakdowns as labelled bars, largest first. */
export const breakdownsPanel: TimelinePanel = {
  id: 'breakdowns',
  when: ({ summary }) => Boolean(summary.metrics?.breakdowns?.length),
  render: ({ summary, locale }) => (
    <>
      {summary.metrics!.breakdowns!.map((group) => {
        const items = [...group.items].sort((a, b) => b.value - a.value);
        const peak = Math.max(...items.map((item) => item.value), 1);
        return (
          <div key={group.title} className="strata-measure-group">
            <h4>{group.title}</h4>
            <ol className="strata-bars">
              {items.map((item) => (
                <li key={item.label}>
                  <span className="strata-bar-label">{item.label}</span>
                  <span className="strata-bar-value">{formatNumber(item.value, locale)}</span>
                  <span
                    className="strata-bar"
                    aria-hidden="true"
                    style={{ '--share': `${(item.value / peak) * 100}%` } as CSSProperties}
                  />
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </>
  ),
};

/** The panels shown when a host supplies none. */
export const defaultPanels: TimelinePanel[] = [
  changesPanel,
  additionalStatsPanel,
  additionalThemesPanel,
  seriesPanel,
  figuresPanel,
  breakdownsPanel,
];

export function panelTitle(panel: TimelinePanel, context: PanelContext): string | undefined {
  return typeof panel.title === 'function' ? panel.title(context) : panel.title;
}
