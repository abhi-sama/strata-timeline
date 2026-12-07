import { describe, expect, it } from 'vitest';
import { type RangePreset, type RangeValue, buildPeriodTree, isoToDay } from '../../src';
import { composeSummary } from './compose';
import { DATASETS, createMockLoader, createMockSource } from './source';

const TODAYS = ['2026-12-06', '2026-08-14', '2027-03-01', '2026-02-28'];
const PRESETS: RangePreset[] = ['3m', '6m', '1y', '2y'];

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

describe('demonstration summaries', () => {
  it('are 150 to 200 words for every period of every preset, in every dataset', () => {
    for (const dataset of DATASETS) {
      for (const today of TODAYS) {
        for (const preset of PRESETS) {
          for (const alignment of ['rolling', 'calendar'] as const) {
            const tree = buildPeriodTree({ kind: 'preset', preset }, { today, alignment });
            for (const period of tree.byId.values()) {
              const summary = composeSummary(dataset, period, isoToDay(today));
              if (summary.empty) continue;
              const count = wordCount(summary.summary!);
              expect(count, `${dataset.id} ${period.id}: ${count} words`).toBeGreaterThanOrEqual(150);
              expect(count, `${dataset.id} ${period.id}: ${count} words`).toBeLessThanOrEqual(200);
              expect(summary.headline).toBeTruthy();
              expect(summary.id).toBe(period.id);
            }
          }
        }
      }
    }
  });

  it('are 150 to 200 words for custom ranges of any length', () => {
    const today = '2026-12-06';
    const ranges: RangeValue[] = [
      { kind: 'custom', start: '2026-12-01', end: '2026-12-06' },
      { kind: 'custom', start: '2026-11-20', end: '2026-11-20' },
      { kind: 'custom', start: '2026-09-14', end: '2026-11-02' },
      { kind: 'custom', start: '2025-03-03', end: '2026-10-19' },
      { kind: 'custom', start: '2025-01-01', end: '2026-12-06' },
    ];
    for (const dataset of DATASETS) {
      for (const range of ranges) {
        const tree = buildPeriodTree(range, { today });
        const period = [...tree.byId.values()][0]!;
        const count = wordCount(composeSummary(dataset, period, isoToDay(today)).summary!);
        expect(count, `${dataset.id} ${period.id}: ${count} words`).toBeGreaterThanOrEqual(150);
        expect(count, `${dataset.id} ${period.id}: ${count} words`).toBeLessThanOrEqual(200);
      }
    }
  });

  it('carry plausible measures', () => {
    const today = '2026-12-06';
    const tree = buildPeriodTree({ kind: 'preset', preset: '1y' }, { today });
    for (const dataset of DATASETS) {
      for (const period of tree.byId.values()) {
        const { metrics, empty } = composeSummary(dataset, period, isoToDay(today));
        if (empty) continue;
        const bands = metrics!.sentiment!.distribution!;
        expect(bands.reduce((sum, band) => sum + band.share, 0)).toBeCloseTo(1, 9);
        for (const band of bands) expect(band.share).toBeGreaterThan(0);
        expect(metrics!.figures![0]!.items.length).toBeGreaterThanOrEqual(3);
        expect(metrics!.breakdowns).toHaveLength(2);
        for (const group of metrics!.breakdowns!) {
          const total = group.items.reduce((sum, item) => sum + item.value, 0);
          expect(total).toBeLessThanOrEqual((metrics!.stats![0]!.value as number) + group.items.length);
        }
        expect(metrics?.sentiment?.score).toBeGreaterThanOrEqual(-1);
        expect(metrics?.sentiment?.score).toBeLessThanOrEqual(1);
        expect(metrics?.stats).toHaveLength(3);
        expect(metrics?.series?.points.length).toBeGreaterThan(0);
        const shares = metrics!.themes!.map((theme) => theme.share!);
        expect(shares.reduce((sum, share) => sum + share, 0)).toBeLessThanOrEqual(1 + 1e-9);
        expect([...shares].sort((a, b) => b - a)).toEqual(shares);
        expect(metrics!.trend!.points.length).toBeGreaterThanOrEqual(2);
        expect(Math.max(...metrics!.trend!.points)).toBeGreaterThan(0);
        expect(metrics!.stats!.map((stat) => stat.icon)).toEqual(['notes', 'people', 'places']);
      }
    }
  });

  it('say so in the periods above any month with nothing recorded', () => {
    const today = '2026-12-06';
    const tree = buildPeriodTree({ kind: 'preset', preset: '1y' }, { today });
    for (const dataset of DATASETS.filter(({ quiet }) => Object.keys(quiet).length > 0)) {
      const months = tree.byLevel.month!.map((month) => composeSummary(dataset, month, isoToDay(today)));
      const empty = months.filter((summary) => summary.empty);
      expect(empty).toHaveLength(1);
      expect(empty[0]!.metrics).toBeUndefined();
      expect(empty[0]!.summary).toMatch(/^Nothing was logged/);

      const gap = tree.byId.get(empty[0]!.id)!;
      const quarter = composeSummary(dataset, tree.byId.get(gap.parentId!)!, isoToDay(today));
      expect(quarter.empty).toBeUndefined();
      expect(quarter.summary).toContain('Nothing was logged in');
      expect(quarter.metrics!.series!.points.filter((point) => point.value === 0)).toHaveLength(1);

      // The month after compares itself with the last month that has data.
      const next = tree.byLevel.month![tree.byLevel.month!.indexOf(gap) + 1]!;
      expect(composeSummary(dataset, next, isoToDay(today)).summary).toContain('last month with data');
    }
  });

  it('use the displayed record counts and lead measure in the domain summaries', () => {
    const today = '2026-12-06';
    const tree = buildPeriodTree({ kind: 'preset', preset: '2y' }, { today });
    for (const dataset of DATASETS) {
      const { reporting } = dataset;
      if (!('figures' in reporting)) continue;
      expect(tree.levels).toEqual(['month', 'quarter', 'half', 'year']);
      for (const period of tree.byId.values()) {
        const { summary, metrics } = composeSummary(dataset, period, isoToDay(today));
        const [records, reach, footprint] = metrics!.stats!;
        const [leadMeasure] = metrics!.figures![0]!.items;
        expect(summary).toContain(
          `${records!.value.toLocaleString('en')} ${reporting.records} covering ${reach!.value.toLocaleString('en')} ${dataset.people} across ${footprint!.value} ${dataset.places}`,
        );
        expect(summary).toContain(reporting.figureSummary.replace('{value}', String(leadMeasure!.value)));
      }
    }
  });

  it('give every period in a range its own headline, and columns that add up the same at every level', () => {
    const today = '2026-12-06';
    for (const dataset of DATASETS) {
      for (const preset of PRESETS) {
        const tree = buildPeriodTree({ kind: 'preset', preset }, { today });
        const summaries = [...tree.byId.values()].map((period) => composeSummary(dataset, period, isoToDay(today)));
        const headlines = summaries.filter((summary) => !summary.empty).map((summary) => summary.headline!);
        const repeats = headlines.filter((headline, at) => headlines.indexOf(headline) !== at);
        // Months may share a headline when nothing changed; no other level may, and never neighbours.
        for (const level of tree.levels.slice(1)) {
          const own = tree.byLevel[level]!.map((period) => summaries.find((summary) => summary.id === period.id)!.headline);
          expect(new Set(own).size, `${dataset.id} ${preset} ${level}`).toBe(own.length);
        }
        expect(repeats.length, `${dataset.id} ${preset}: ${repeats.join(' | ')}`).toBeLessThanOrEqual(headlines.length / 4);

        for (const quarter of tree.byLevel.quarter ?? []) {
          const points = summaries.find((summary) => summary.id === quarter.id)!.metrics?.series?.points ?? [];
          quarter.childIds.forEach((id, at) => {
            const month = summaries.find((summary) => summary.id === id)!;
            const total = month.metrics?.series?.points.reduce((sum, point) => sum + point.value, 0) ?? 0;
            expect(total, `${dataset.id} ${id}`).toBe(points[at]?.value ?? 0);
          });
        }
      }
    }
  });

  it('are the same every time for the same period', () => {
    const today = '2026-12-06';
    const tree = buildPeriodTree({ kind: 'preset', preset: '2y' }, { today });
    const period = [...tree.byId.values()][5]!;
    const a = composeSummary(DATASETS[0]!, period, isoToDay(today));
    const b = composeSummary(DATASETS[0]!, period, isoToDay(today));
    expect(a).toEqual(b);
  });
});

describe('mock loader', () => {
  const today = '2026-12-06';
  const tree = buildPeriodTree({ kind: 'preset', preset: '1y' }, { today });
  const request = (signal: AbortSignal, sourceId = 'therapy') => ({
    range: tree.range,
    periods: tree.levels.flatMap((level) => tree.byLevel[level] ?? []),
    tree,
    sourceId,
    signal,
  });

  it('delivers every requested period, finer levels before coarser ones', async () => {
    const order: string[] = [];
    await createMockLoader({ today, speed: 0 })(request(new AbortController().signal), (summaries) => {
      for (const summary of summaries) order.push(summary.id.split(':')[0]!);
    });
    expect(order).toHaveLength(19);
    expect([...new Set(order)]).toEqual(['month', 'quarter', 'half', 'year']);
  });

  it('stops delivering when the request is aborted', async () => {
    const controller = new AbortController();
    let delivered = 0;
    const done = createMockLoader({ today, speed: 0.02 })(request(controller.signal), (summaries) => {
      delivered += summaries.length;
      controller.abort(new DOMException('Aborted', 'AbortError'));
    });
    await expect(done).rejects.toThrow('Aborted');
    expect(delivered).toBeLessThan(19);
  });

  it('answers from the dataset the reader chose', async () => {
    const loader = createMockLoader({ today, speed: 0 });
    const firstSummary = async (sourceId: string) => {
      let first: string | undefined;
      await loader(request(new AbortController().signal, sourceId), (summaries) => {
        first ??= summaries[0]?.summary;
      });
      return first;
    };
    for (const [id, marker] of [
      ['therapy', 'HCPs'],
      ['institution', 'clinicians'],
      ['wealth', 'client reviews'],
      ['research', 'analyst notes'],
      ['support', 'closed tickets'],
      ['retail', 'store reports'],
    ] as const) {
      expect(await firstSummary(id)).toContain(marker);
    }
    expect(await firstSummary('unknown')).toContain('HCPs');
  });
});

describe('mock source', () => {
  const today = '2026-12-06';
  const tree = buildPeriodTree({ kind: 'preset', preset: '1y' }, { today });
  const all = tree.levels.flatMap((level) => tree.byLevel[level] ?? []);
  const request = (periods = all, source = tree) => ({
    range: source.range,
    periods,
    tree: source,
    sourceId: 'therapy',
    signal: new AbortController().signal,
  });
  const read = async (loader: ReturnType<typeof createMockSource>['load'], periods = all, source = tree) => {
    const seen = new Map<string, string>();
    const returned = await loader(request(periods, source), (summaries) => {
      for (const summary of summaries) seen.set(summary.id, summary.availability ?? 'available');
    });
    for (const summary of returned ?? []) seen.set(summary.id, summary.availability ?? 'available');
    return seen;
  };
  const count = (seen: Map<string, string>, availability: string) =>
    [...seen.values()].filter((value) => value === availability).length;

  it('starts ready by default, with nothing to generate', async () => {
    const seen = await read(createMockSource({ today, speed: 0 }).load);
    expect(count(seen, 'available')).toBe(19);
  });

  it('reports every period as not generated on a first run, and never generates on a read', async () => {
    const source = createMockSource({ today, speed: 0, state: 'first-run' });
    expect(count(await read(source.load), 'not-generated')).toBe(19);
    expect(count(await read(source.load), 'not-generated')).toBe(19);
  });

  it('generates in rounds, finest first, and keeps what it wrote', async () => {
    const source = createMockSource({ today, speed: 0, state: 'first-run' });
    const order: string[] = [];
    await source.generate(request(), (summaries) => {
      for (const summary of summaries) order.push(summary.id.split(':')[0]!);
    });
    expect(order).toHaveLength(19);
    expect([...new Set(order)]).toEqual(['month', 'quarter', 'half', 'year']);
    expect(count(await read(source.load), 'available')).toBe(19);
  });

  it('is missing everything that touches the last three months when partly generated', async () => {
    const seen = await read(createMockSource({ today, speed: 0, state: 'partial' }).load);
    const missing = [...seen].filter(([, availability]) => availability === 'not-generated').map(([id]) => id.split(':')[0]);
    expect(missing.sort()).toEqual(['half', 'month', 'month', 'month', 'quarter', 'year']);
    expect(count(seen, 'available')).toBe(13);
  });

  it('has nothing at all when there is no data', async () => {
    expect(count(await read(createMockSource({ today, speed: 0, state: 'no-data' }).load), 'no-data')).toBe(19);
  });

  it('fails the first generation part-way and finishes the rest when asked again', async () => {
    const source = createMockSource({ today, speed: 0, state: 'first-run', failGeneration: true });
    const written: string[] = [];
    const deliver = (summaries: { id: string }[]) => {
      for (const summary of summaries) written.push(summary.id);
    };
    await expect(source.generate(request(), deliver)).rejects.toThrow('stopped responding');
    expect(written).toHaveLength(5);
    await source.generate(request(all.filter((period) => !written.includes(period.id))), deliver);
    expect(new Set(written).size).toBe(19);
  });

  it('writes a custom range only when asked, then has it', async () => {
    const custom = buildPeriodTree({ kind: 'custom', start: '2026-09-14', end: '2026-11-02' }, { today });
    const periods = custom.byLevel.custom ?? [];
    const source = createMockSource({ today, speed: 0 });
    expect(count(await read(source.load, periods, custom), 'not-generated')).toBe(1);
    await source.generate(request(periods, custom), () => {});
    expect(count(await read(source.load, periods, custom), 'available')).toBe(1);
  });

  it('estimates a year of summaries at the pace it writes them', () => {
    const [low, high] = createMockSource({ today }).estimate(all);
    expect(low).toBeGreaterThan(10);
    expect(high).toBeLessThan(35);
  });
});
