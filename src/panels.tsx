import type { CSSProperties } from 'react';
import { TrendDown, TrendFlat, TrendUp } from './components/icons';
import type { Figure, PanelContext, TimelinePanel, Trend } from './types';

const numberFormats = new Map<string, Intl.NumberFormat>();

function formatNumber(value: number | string, locale: string | undefined): string {
  if (typeof value === 'string') return value;
  const key = locale ?? '';
  let formatter = numberFormats.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    numberFormats.set(key, formatter);
  }
  return formatter.format(value);
}

function signedScore(score: number): string {
  return `${score > 0 ? '+' : score < 0 ? '−' : ''}${Math.abs(score).toFixed(2)}`;
}

const TREND_WORD: Record<Trend, string> = { up: 'rising', down: 'falling', flat: 'steady' };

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

/** Sentiment as a position on its scale and, when given, as a distribution across bands. */
export const sentimentPanel: TimelinePanel = {
  id: 'sentiment',
  title: 'Sentiment',
  when: ({ summary }) => Boolean(summary.metrics?.sentiment),
  render: ({ summary, labels }) => {
    const { score, label, distribution } = summary.metrics!.sentiment!;
    const at = ((Math.min(Math.max(score, -1), 1) + 1) / 2) * 100;
    const total = distribution?.reduce((sum, band) => sum + band.share, 0) ?? 0;
    return (
      <>
        <p className="strata-sentiment-value">
          <strong>{signedScore(score)}</strong>
          {label ? <span>{label}</span> : null}
        </p>
        <div
          className="strata-sentiment-scale"
          role="img"
          aria-label={`${signedScore(score)} on a scale from −1, ${labels.sentimentLow}, to +1, ${labels.sentimentHigh}`}
          style={{ '--at': `${at}%` } as CSSProperties}
        >
          <span className="strata-sentiment-mark" />
        </div>
        <div className="strata-sentiment-ends" aria-hidden="true">
          <span>{labels.sentimentLow}</span>
          <span>{labels.sentimentHigh}</span>
        </div>
        {distribution && distribution.length > 0 && total > 0 ? (
          <>
            <div className="strata-bands" aria-hidden="true">
              {distribution.map((band, index) => (
                <span
                  key={band.label}
                  style={
                    {
                      flexGrow: band.share / total,
                      '--band': distribution.length > 1 ? index / (distribution.length - 1) : 1,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
            <ul className="strata-band-key">
              {distribution.map((band, index) => (
                <li
                  key={band.label}
                  style={{ '--band': distribution.length > 1 ? index / (distribution.length - 1) : 1 } as CSSProperties}
                >
                  <span className="strata-band-swatch" aria-hidden="true" />
                  {band.label}
                  <span className="strata-band-share">{Math.round((band.share / total) * 100)}%</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </>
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

/** Key themes with their share and direction. */
export const themesPanel: TimelinePanel = {
  id: 'themes',
  title: 'Key themes',
  when: ({ summary }) => Boolean(summary.metrics?.themes?.length),
  render: ({ summary }) => (
    <ul className="strata-bars" data-lead>
      {summary.metrics!.themes!.map((theme) => (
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
  ),
};

/** Groups of labelled figures, each under its own title. */
export const figuresPanel: TimelinePanel = {
  id: 'figures',
  when: ({ summary }) => Boolean(summary.metrics?.figures?.length),
  render: ({ summary, locale }) => (
    <>
      {summary.metrics!.figures!.map((group) => (
        <div key={group.title} className="strata-measure-group">
          <h3>{group.title}</h3>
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
            <h3>{group.title}</h3>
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
  statsPanel,
  sentimentPanel,
  seriesPanel,
  themesPanel,
  figuresPanel,
  breakdownsPanel,
];

export function panelTitle(panel: TimelinePanel, context: PanelContext): string | undefined {
  return typeof panel.title === 'function' ? panel.title(context) : panel.title;
}
