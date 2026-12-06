import { describe, expect, it } from 'vitest';
import { bandColor, bandsOf, signedScore, toneOfScore, wholePercents } from './sentiment';

describe('tone', () => {
  it('is positive, mixed or negative by the score', () => {
    expect(toneOfScore(0.31)).toBe('positive');
    expect(toneOfScore(0.15)).toBe('positive');
    expect(toneOfScore(0.14)).toBe('mixed');
    expect(toneOfScore(0)).toBe('mixed');
    expect(toneOfScore(-0.14)).toBe('mixed');
    expect(toneOfScore(-0.15)).toBe('negative');
    expect(toneOfScore(-0.6)).toBe('negative');
  });

  it('writes a score with its sign, and zero without one', () => {
    expect(signedScore(0.314)).toBe('+0.31');
    expect(signedScore(-0.08)).toBe('−0.08');
    expect(signedScore(0.004)).toBe('0.00');
    expect(signedScore(-0.004)).toBe('0.00');
  });
});

describe('distribution bands', () => {
  it('gives three bands the three tones, most positive first', () => {
    const bands = bandsOf([
      { label: 'Negative', share: 0.1 },
      { label: 'Mixed', share: 0.3 },
      { label: 'Positive', share: 0.6 },
    ]);
    expect(bands.map((band) => band.label)).toEqual(['Positive', 'Mixed', 'Negative']);
    expect(bands.map((band) => band.color)).toEqual(['var(--positive)', 'var(--mixed)', 'var(--negative)']);
  });

  it('normalises shares and leaves out a distribution with nothing in it', () => {
    const bands = bandsOf([
      { label: 'Low', share: 1 },
      { label: 'High', share: 3 },
    ]);
    expect(bands.map((band) => band.share)).toEqual([0.75, 0.25]);
    expect(bandsOf([{ label: 'Low', share: 0 }])).toEqual([]);
    expect(bandsOf(undefined)).toEqual([]);
  });

  it('spreads other numbers of bands between the tones', () => {
    expect(bandColor(0, 5)).toBe('var(--negative)');
    expect(bandColor(2, 5)).toBe('var(--mixed)');
    expect(bandColor(4, 5)).toBe('var(--positive)');
    expect(bandColor(1, 5)).toContain('var(--negative), var(--mixed) 50%');
    expect(bandColor(0, 1)).toBe('var(--positive)');
  });

  it('rounds shares to whole percentages that add up to 100', () => {
    expect(wholePercents([0.333, 0.333, 0.334])).toEqual([33, 33, 34]);
    expect(wholePercents([0.765, 0.175, 0.06]).reduce((sum, value) => sum + value, 0)).toBe(100);
    expect(wholePercents([1])).toEqual([100]);
  });
});
