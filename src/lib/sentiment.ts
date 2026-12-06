/** The three tones a sentiment is drawn in. Each has one colour, used wherever that sentiment appears. */
export type Tone = 'positive' | 'mixed' | 'negative';

/** A score this far from zero, either way, is no longer mixed. */
export const TONE_THRESHOLD = 0.15;

/** The tone of a score between -1 (negative) and +1 (positive). */
export function toneOfScore(score: number): Tone {
  if (score >= TONE_THRESHOLD) return 'positive';
  if (score <= -TONE_THRESHOLD) return 'negative';
  return 'mixed';
}

/** "+0.31", "−0.08", "0.00". */
export function signedScore(score: number): string {
  const rounded = Math.abs(score).toFixed(2);
  if (Number(rounded) === 0) return rounded;
  return `${score > 0 ? '+' : '−'}${rounded}`;
}

/**
 * The colour of one band of a distribution whose bands run from the most
 * negative to the most positive. Three bands are exactly the three tones; any
 * other number is spread between them.
 */
export function bandColor(index: number, count: number): string {
  const at = count > 1 ? index / (count - 1) : 1;
  if (at <= 0) return 'var(--negative)';
  if (at >= 1) return 'var(--positive)';
  if (at === 0.5) return 'var(--mixed)';
  return at < 0.5
    ? `color-mix(in oklch, var(--negative), var(--mixed) ${Math.round(at * 200)}%)`
    : `color-mix(in oklch, var(--mixed), var(--positive) ${Math.round((at - 0.5) * 200)}%)`;
}

export interface Band {
  label: string;
  /** Share of the whole, 0 to 1. */
  share: number;
  color: string;
}

/** A distribution ready to draw: most positive band first, shares normalised, each with its colour. */
export function bandsOf(distribution: { label: string; share: number }[] | undefined): Band[] {
  if (!distribution || distribution.length === 0) return [];
  const total = distribution.reduce((sum, band) => sum + Math.max(band.share, 0), 0);
  if (total <= 0) return [];
  return distribution
    .map((band, index) => ({
      label: band.label,
      share: Math.max(band.share, 0) / total,
      color: bandColor(index, distribution.length),
    }))
    .reverse();
}

/** Whole percentages for a set of shares that still add up to 100. */
export function wholePercents(shares: number[]): number[] {
  const exact = shares.map((share) => share * 100);
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest);
  for (const { index } of order) {
    if (left <= 0) break;
    floors[index]! += 1;
    left -= 1;
  }
  return floors;
}
