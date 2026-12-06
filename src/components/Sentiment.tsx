import { type CSSProperties, useId } from 'react';
import { type Band, type Tone, bandsOf, signedScore, toneOfScore, wholePercents } from '../lib/sentiment';
import type { PeriodMetrics, TimelineLabels } from '../types';

type Sentiment = NonNullable<PeriodMetrics['sentiment']>;

export function toneOf(sentiment: Sentiment): Tone {
  return sentiment.tone ?? toneOfScore(sentiment.score);
}

/** A sentiment in words and figures, on its tone's colour. The colour never stands alone. */
export function TonePill({ sentiment, labels }: { sentiment: Sentiment; labels: TimelineLabels }) {
  const tone = toneOf(sentiment);
  return (
    <p className="strata-tone" data-tone={tone}>
      <span className="strata-tone-dot" aria-hidden="true" />
      <span className="strata-tone-label">{sentiment.label ?? labels.tones[tone]}</span>
      <span className="strata-tone-score">
        <span className="strata-sr-only">, score </span>
        {signedScore(sentiment.score)}
      </span>
    </p>
  );
}

/** How a period divides across its sentiment bands: one bar, most positive first, and a key with each share. */
export function Distribution({ bands }: { bands: Band[] }) {
  if (bands.length === 0) return null;
  const percents = wholePercents(bands.map((band) => band.share));
  return (
    <div className="strata-dist">
      <div className="strata-dist-bar" aria-hidden="true">
        {bands.map((band) => (
          <span key={band.label} style={{ flexGrow: band.share, background: band.color }} />
        ))}
      </div>
      <ul className="strata-dist-key">
        {bands.map((band, index) => (
          <li key={band.label}>
            <span className="strata-swatch" aria-hidden="true" style={{ background: band.color }} />
            <span className="strata-dist-label">{band.label}</span>{' '}
            <span className="strata-dist-share">{percents[index]}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const RING_RADIUS = 38;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** The same distribution as a ring, with the largest band named in the middle. */
export function SentimentRing({ sentiment }: { sentiment: Sentiment }) {
  const titleId = useId();
  const bands = bandsOf(sentiment.distribution);
  if (bands.length === 0) return null;
  const percents = wholePercents(bands.map((band) => band.share));
  const lead = bands.reduce((best, band, index) => (band.share > bands[best]!.share ? index : best), 0);
  // A hair of space between bands, so two neighbours never read as one arc.
  const gap = bands.length > 1 ? 2.5 : 0;
  const starts = bands.map((_, index) => bands.slice(0, index).reduce((sum, band) => sum + band.share, 0) * RING_LENGTH);
  return (
    <div className="strata-ring">
      <svg viewBox="0 0 100 100" role="img" aria-labelledby={titleId}>
        <title id={titleId}>
          {bands.map((band, index) => `${band.label} ${percents[index]}%`).join(', ')}
        </title>
        <circle className="strata-ring-track" cx="50" cy="50" r={RING_RADIUS} />
        {bands.map((band, index) => {
          const dash = Math.max(band.share * RING_LENGTH - gap, 0.01);
          return (
            <circle
              key={band.label}
              cx="50"
              cy="50"
              r={RING_RADIUS}
              style={{ stroke: band.color } as CSSProperties}
              strokeDasharray={`${dash} ${RING_LENGTH - dash}`}
              strokeDashoffset={-starts[index]!}
            />
          );
        })}
      </svg>
      <p className="strata-ring-lead" aria-hidden="true">
        <strong>{percents[lead]}%</strong>
        <span>{bands[lead]!.label}</span>
      </p>
    </div>
  );
}
