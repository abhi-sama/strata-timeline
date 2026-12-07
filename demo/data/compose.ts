/**
 * Demonstration data only. Every source describes an invented setting.
 *
 * A dataset is a small fact base (themes that rise and fall over 24 months,
 * a handful of dated events, some volume and tone curves). `composeSummary`
 * writes a summary for any span of days from those facts, the way a
 * summarising service would, so every period at every level and any custom
 * range has something specific to say.
 */
import {
  civilFromDay,
  clamp,
  daysInMonth,
  formatDay,
  formatPeriod,
  type Figure,
  fromMonthIndex,
  monthEndDay,
  monthIndex,
  monthNames,
  monthStartDay,
  type Period,
  type PeriodSummary,
  type Trend,
} from '../../src';

/** Months of authored history. Index 0 is the oldest month, 23 the month in progress. */
export const HISTORY_MONTHS = 24;

type Keyframes = [month: number, value: number][];

export interface TopicDef {
  label: string;
  /** Relative weight over the 24 months, as keyframes. */
  curve: Keyframes;
  rising: string;
  steady: string;
  easing: string;
  /** What to watch next when this theme leads. */
  watch: string;
  headline: Record<Trend, string>;
}

export interface DatasetDef {
  id: string;
  label: string;
  description: string;
  /** People, organisations or accounts represented in the records. */
  people: string;
  places: string;
  reporting:
    | { person: string }
    | {
        recorder: string;
        records: string;
        figureTitle: string;
        /** Sentence about the first figure, with its formatted value inserted as `{value}`. */
        figureSummary: string;
        figures: MeasureDef[];
      };
  volume: Keyframes;
  reach: Keyframes;
  footprint: Keyframes;
  tone: Keyframes;
  topics: TopicDef[];
  /** Dated events, by month index. */
  events: Record<number, string>;
  /** A headline for each event, for the month it happened in. */
  eventTitles: Record<number, string>;
  regional: string[];
  method: string;
  extras: string[];
  /** Months with nothing recorded, by month index, with the reason. `{name}` is the period. */
  quiet: Record<number, string>;
  /** Where the interactions happened, as ranked breakdowns. */
  coverage: {
    title: string;
    /** Share of all interactions these items account for between them. */
    of: number;
    items: [label: string, weight: number][];
  }[];
}

interface MeasureDef {
  label: string;
  /** Monthly totals are prorated by days. Means are weighted by record volume. */
  aggregation: 'total' | 'mean';
  curve: Keyframes;
  unit?: string;
  decimals?: number;
}

function interpolate(frames: Keyframes, month: number): number {
  const first = frames[0]!;
  if (month <= first[0]) return first[1];
  for (let index = 1; index < frames.length; index += 1) {
    const [x1, y1] = frames[index]!;
    const [x0, y0] = frames[index - 1]!;
    if (month <= x1) return y0 + ((y1 - y0) * (month - x0)) / (x1 - x0);
  }
  return frames[frames.length - 1]![1];
}

/** Small repeatable wobble so curves do not look drawn with a ruler. */
function wobble(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

interface SpanFacts {
  interactions: number;
  people: number;
  places: number;
  measures: Figure[];
  tone: number;
  shares: number[];
  events: { month: number; history: number; text: string }[];
  months: number;
  /** Nothing was recorded anywhere in the span. */
  silent: boolean;
  /** Most of the span's days fall in months with nothing recorded, so it is no basis for comparison. */
  thin: boolean;
  /** Months inside the span with nothing recorded. */
  gaps: number[];
}

interface MonthSlice {
  /** Index into the 24 months of history, clamped. */
  history: number;
  /** Absolute month index. */
  absolute: number;
  /** Share of the month's days inside the span. */
  weight: number;
  firstDay: number;
  lastDay: number;
}

function slices(startDay: number, endDay: number, currentMonth: number): MonthSlice[] {
  const first = civilFromDay(startDay);
  const last = civilFromDay(endDay);
  const result: MonthSlice[] = [];
  for (let absolute = monthIndex(first.year, first.month); absolute <= monthIndex(last.year, last.month); absolute += 1) {
    const monthStart = monthStartDay(absolute);
    const monthEnd = monthEndDay(absolute);
    const firstDay = Math.max(startDay, monthStart);
    const lastDay = Math.min(endDay, monthEnd);
    const { year, month } = fromMonthIndex(absolute);
    result.push({
      history: clamp(HISTORY_MONTHS - 1 - (currentMonth - absolute), 0, HISTORY_MONTHS - 1),
      absolute,
      weight: (lastDay - firstDay + 1) / daysInMonth(year, month),
      firstDay,
      lastDay,
    });
  }
  return result;
}

function factsFor(dataset: DatasetDef, startDay: number, endDay: number, currentMonth: number): SpanFacts {
  const parts = slices(startDay, endDay, currentMonth);
  let interactions = 0;
  let toneSum = 0;
  let people = 0;
  let places = 0;
  const definitions = 'figures' in dataset.reporting ? dataset.reporting.figures : [];
  const measureSums = definitions.map(() => 0);
  const shares = dataset.topics.map(() => 0);
  const events: SpanFacts['events'] = [];
  const gaps: number[] = [];
  let quietDays = 0;

  parts.forEach((part, position) => {
    const m = part.history;
    if (dataset.quiet[m]) {
      gaps.push(part.absolute);
      quietDays += part.lastDay - part.firstDay + 1;
      return;
    }
    const volume = interpolate(dataset.volume, m) * (1 + wobble(m + 1) * 0.16) * part.weight;
    interactions += volume;
    definitions.forEach(({ aggregation, curve }, index) => {
      measureSums[index]! += interpolate(curve, m) * (aggregation === 'total' ? part.weight : volume);
    });
    toneSum += (interpolate(dataset.tone, m) + wobble(m + 31) * 0.08) * volume;
    // Each further month reaches mostly the same people and places, plus some new ones.
    const carry = position === 0 ? 1 : 0.34;
    people += interpolate(dataset.reach, m) * (1 + wobble(m + 61) * 0.1) * Math.sqrt(part.weight) * carry;
    places += interpolate(dataset.footprint, m) * Math.sqrt(part.weight) * (position === 0 ? 1 : 0.16);
    dataset.topics.forEach((topic, index) => {
      shares[index]! += Math.max(interpolate(topic.curve, m) + wobble(m * 7 + index) * 0.03, 0.01) * volume;
    });
    const event = dataset.events[m];
    const eventDay = monthStartDay(part.absolute) + 9;
    if (event && eventDay >= part.firstDay && eventDay <= part.lastDay) {
      events.push({ month: part.absolute, history: m, text: event });
    }
  });

  const total = shares.reduce((sum, value) => sum + value, 0) || 1;
  const logged = Math.max(Math.round(interactions), 1);
  // A short span cannot reach more people than it had conversations, or more places than people.
  const reached = clamp(Math.round(people), 1, Math.max(Math.round(logged * 0.8), 1));
  return {
    interactions: logged,
    people: reached,
    places: clamp(Math.round(places), 1, Math.max(Math.round(reached * 0.7), 1)),
    measures: definitions.map(({ label, aggregation, unit, decimals }, index) => {
      const amount = measureSums[index]! / (aggregation === 'mean' ? Math.max(interactions, 1e-9) : 1);
      const value = amount.toLocaleString('en', { maximumFractionDigits: decimals ?? 0 });
      return { label, value: `${value}${unit ?? ''}` };
    }),
    tone: clamp(toneSum / Math.max(interactions, 1e-9), -1, 1),
    shares: shares.map((value) => value / total),
    events,
    months: parts.reduce((sum, part) => sum + part.weight, 0),
    silent: gaps.length === parts.length,
    thin: quietDays * 2 > endDay - startDay + 1,
    gaps,
  };
}

function toneLabel(score: number): string {
  if (score >= 0.45) return 'Favourable';
  if (score >= 0.15) return 'Cautiously positive';
  if (score > -0.15) return 'Mixed';
  if (score > -0.45) return 'Cautious';
  return 'Critical';
}

function trendOf(now: number, before: number): Trend {
  const delta = now - before;
  if (delta > 0.02) return 'up';
  if (delta < -0.02) return 'down';
  return 'flat';
}

function percent(share: number): number {
  return Math.round(share * 100);
}

function signed(value: number): string {
  return `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}`;
}

function spanNoun(period: Period): string {
  switch (period.level) {
    case 'month':
      return 'month';
    case 'quarter':
      return 'three months';
    case 'half':
      return 'six months';
    case 'year':
      return 'twelve months';
    default:
      return 'period of the same length';
  }
}

function words(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Tagged insights in a span: one interaction usually yields more than one. Counted month by month, so every view of the same days agrees. */
function insightsIn(dataset: DatasetDef, startDay: number, endDay: number, currentMonth: number): number {
  let total = 0;
  for (const part of slices(startDay, endDay, currentMonth)) {
    if (dataset.quiet[part.history]) continue;
    const volume = interpolate(dataset.volume, part.history) * (1 + wobble(part.history + 1) * 0.16) * part.weight;
    total += volume * (1.6 + wobble(part.absolute + 17) * 0.3);
  }
  return total;
}

/**
 * Insight volume over the period, in the grain that gives a readable chart:
 * days for a couple of weeks, weeks for a month or two, months beyond that.
 * The columns always add up to the period's total.
 */
function seriesFor(dataset: DatasetDef, period: Period, currentMonth: number): PeriodSummary['metrics'] {
  const short = monthNames('en', 'short');
  const days = period.endDay - period.startDay + 1;
  const grain = days <= 14 ? 'day' : days <= 62 ? 'week' : 'month';
  const buckets: { label: string; weight: number }[] = [];

  if (grain === 'month') {
    for (const part of slices(period.startDay, period.endDay, currentMonth)) {
      buckets.push({
        label: short[fromMonthIndex(part.absolute).month - 1]!,
        weight: insightsIn(dataset, part.firstDay, part.lastDay, currentMonth),
      });
    }
  } else {
    const step = grain === 'day' ? 1 : 7;
    for (let start = period.startDay; start <= period.endDay; start += step) {
      const end = Math.min(start + step - 1, period.endDay);
      const { day, month } = civilFromDay(start);
      // Weekends are quiet, and no two days or weeks are alike.
      const weekday = (((start + 3) % 7) + 7) % 7; // 0 is Monday
      const lull = grain === 'day' && weekday >= 5 ? 0.18 : 1;
      buckets.push({
        label: grain === 'day' && start !== period.startDay && day !== 1 ? String(day) : `${day} ${short[month - 1]!}`,
        weight: insightsIn(dataset, start, end, currentMonth) * (1 + wobble(start) * 0.3) * lull,
      });
    }
  }

  if (grain === 'month') {
    // Each month's column is that month's own total, so it matches the month's chart exactly.
    return { series: { label: 'Insight volume by month', points: buckets.map(({ label, weight }) => ({ label, value: Math.round(weight) })) } };
  }

  const total = Math.round(insightsIn(dataset, period.startDay, period.endDay, currentMonth));
  const weight = buckets.reduce((sum, bucket) => sum + bucket.weight, 0) || 1;
  const points = buckets.map((bucket) => ({ label: bucket.label, value: Math.round((bucket.weight / weight) * total) }));
  // Put what rounding left over on the tallest column.
  const drift = total - points.reduce((sum, point) => sum + point.value, 0);
  const tallest = points.reduce((best, point) => (point.value > best.value ? point : best), points[0]!);
  tallest.value += drift;
  return { series: { label: `Insight volume by ${grain}`, points } };
}

/** The shape of insight volume across the period, in equal steps, for the curve on the period's card. */
function trendFor(dataset: DatasetDef, period: Period, currentMonth: number): { label: string; points: number[] } {
  const days = period.endDay - period.startDay + 1;
  const steps = Math.min(days, 16);
  const points: number[] = [];
  for (let step = 0; step < steps; step += 1) {
    const start = period.startDay + Math.floor((step * days) / steps);
    const end = Math.max(period.startDay + Math.floor(((step + 1) * days) / steps) - 1, start);
    const perDay = insightsIn(dataset, start, end, currentMonth) / (end - start + 1);
    points.push(Math.round(perDay * (1 + wobble(start + 3) * 0.34) * 100) / 100);
  }
  return { label: 'Insight volume across the period', points };
}

const LEAD_VERB: Record<Trend, string> = { up: 'climbs to', flat: 'holds at', down: 'eases to' };

/**
 * One line that says what the period was about. Each level says it its own
 * way, so a month, its quarter and its year never share a headline.
 */
function headlineFor(
  dataset: DatasetDef,
  period: Period,
  facts: SpanFacts,
  ranked: { topic: TopicDef; share: number; trend: Trend; was: number }[],
): string {
  const lead = ranked[0]!;
  const second = ranked[1]!;
  const leadBefore = lead.was;
  const title = lead.topic.label;
  const tone = toneLabel(facts.tone).toLowerCase();
  switch (period.level) {
    case 'month': {
      // A dated event is the story of its month. Otherwise the leading theme is.
      const event = facts.events[facts.events.length - 1];
      if (event && dataset.eventTitles[event.history]) return dataset.eventTitles[event.history]!;
      // With no event, the theme that moved most is the story; a month where nothing moved says so in figures.
      const mover = ranked
        .filter((entry) => entry.trend !== 'flat')
        .sort((a, b) => Math.abs(b.share - b.was) - Math.abs(a.share - a.was))[0];
      if (mover) return mover.topic.headline[mover.trend];
      return `A steady month, led by ${title.toLowerCase()} at ${percent(lead.share)}%`;
    }
    case 'quarter':
      return `${title} ${LEAD_VERB[lead.trend]} ${percent(lead.share)}% while ${second.topic.label.toLowerCase()} ${
        second.trend === 'up' ? 'rises to' : second.trend === 'down' ? 'slips to' : 'stays at'
      } ${percent(second.share)}%`;
    case 'half': {
      const points = percent(lead.share) - percent(leadBefore);
      const moved = points === 0 ? 'unchanged' : `${points > 0 ? 'up' : 'down'} ${Math.abs(points)} ${Math.abs(points) === 1 ? 'point' : 'points'}`;
      return `${title} leads the half-year at ${percent(lead.share)}%, ${moved}`;
    }
    case 'year':
      return `${title} leads the year at ${percent(lead.share)}% on a ${tone} tone`;
    default:
      return `${title} leads this range at ${percent(lead.share)}% on a ${tone} tone`;
  }
}

/** How the period's tone divides into bands. The score is the balance of the two ends. */
function toneBands(tone: number, seed: number) {
  const positive = clamp(0.36 + tone * 0.56 + wobble(seed + 5) * 0.04, 0.04, 0.9);
  const negative = clamp(positive - tone, 0.03, 0.96 - positive);
  return [
    { label: 'Negative', share: negative },
    { label: 'Mixed', share: 1 - positive - negative },
    { label: 'Positive', share: positive },
  ];
}

function changeOf(now: number, before: number): number {
  return (now - before) / Math.max(before, 1);
}

function engagementFor(person: string, facts: SpanFacts, before: SpanFacts | null, seed: number) {
  const perPerson = (span: SpanFacts) => span.interactions / span.people;
  const followUps = (span: SpanFacts, at: number) => Math.round(span.interactions * (0.34 + wobble(at + 3) * 0.08));
  const repeat = clamp(1 - facts.people / facts.interactions + wobble(seed + 9) * 0.03, 0.05, 0.9);
  return {
    title: 'Engagement',
    items: [
      {
        label: `Meetings per ${person}`,
        value: Math.round(perPerson(facts) * 10) / 10,
        ...(before ? { change: changeOf(perPerson(facts), perPerson(before)) } : {}),
      },
      {
        label: 'Follow-ups sent',
        value: followUps(facts, seed),
        ...(before ? { change: changeOf(followUps(facts, seed), followUps(before, seed - 1)) } : {}),
      },
      { label: 'Repeat contacts', value: `${percent(repeat)}%` },
      { label: 'Median reply time', value: `${2 + Math.round((wobble(seed + 13) + 0.5) * 3)} days` },
    ],
  };
}

function coverageFor(dataset: DatasetDef, facts: SpanFacts, seed: number) {
  return dataset.coverage.map((group, at) => {
    const weights = group.items.map(([, weight], index) => weight * (1 + wobble(seed + at * 11 + index) * 0.4));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return {
      title: group.title,
      items: group.items
        .map(([label], index) => ({
          label,
          value: Math.round((facts.interactions * group.of * weights[index]!) / total),
        }))
        .filter((item) => item.value > 0),
    };
  });
}

/** Writes the summary a service would return for `period`. */
export function composeSummary(dataset: DatasetDef, period: Period, todayDay: number): PeriodSummary {
  const today = civilFromDay(todayDay);
  const currentMonth = monthIndex(today.year, today.month);
  const length = period.endDay - period.startDay + 1;
  const facts = factsFor(dataset, period.startDay, period.endDay, currentMonth);
  const long = monthNames('en', 'long');
  const name = formatPeriod(period, { locale: 'en' });

  if (facts.silent) {
    const { history } = slices(period.startDay, period.endDay, currentMonth)[0]!;
    return { id: period.id, empty: true, summary: dataset.quiet[history]!.replace('{name}', name) };
  }

  // Compare with the period before, or with the one before that when nothing was recorded in it.
  let before = factsFor(dataset, period.startDay - length, period.startDay - 1, currentMonth);
  const skipped = before.thin;
  if (skipped) before = factsFor(dataset, period.startDay - 2 * length, period.startDay - length - 1, currentMonth);
  const prior = skipped ? `last ${spanNoun(period)} with data` : `previous ${spanNoun(period)}`;

  const ranked = dataset.topics
    .map((topic, index) => ({
      topic,
      share: facts.shares[index]!,
      was: before.shares[index]!,
      trend: trendOf(facts.shares[index]!, before.shares[index]!),
    }))
    .sort((a, b) => b.share - a.share);
  const lead = ranked[0]!;
  const second = ranked[1]!;
  const third = ranked[2];

  const change = (facts.interactions - before.interactions) / Math.max(before.interactions, 1);
  const changeText =
    Math.abs(change) < 0.04
      ? `level with the ${prior}`
      : `${change > 0 ? 'up' : 'down'} ${Math.round(Math.abs(change) * 100)}% on the ${prior}`;

  const when = period.level === 'custom' ? `between ${name.replace(' – ', ' and ')}` : `in ${name}`;
  const reporting = dataset.reporting;
  const domain = 'records' in reporting ? reporting : null;
  const records = domain?.records ?? 'interactions';
  const recorder = domain?.recorder ?? 'Field teams';
  const opener = `${recorder} logged ${facts.interactions.toLocaleString('en')} ${records} ${domain ? 'covering' : 'with'} ${facts.people.toLocaleString('en')} ${dataset.people} across ${facts.places} ${dataset.places} ${when}, ${changeText}.`;
  const measureLine = domain?.figureSummary.replace('{value}', String(facts.measures[0]!.value));

  const pick = (topic: TopicDef, trend: Trend) => (trend === 'up' ? topic.rising : trend === 'down' ? topic.easing : topic.steady);
  const movement = (trend: Trend, now: number, then: number) => {
    const points = Math.abs(percent(now) - percent(then));
    if (trend === 'flat' || points === 0) return 'holding steady';
    return `${trend === 'up' ? 'up' : 'down'} ${points} ${points === 1 ? 'point' : 'points'}`;
  };
  const leadIndex = dataset.topics.indexOf(lead.topic);
  const secondIndex = dataset.topics.indexOf(second.topic);
  const leadLine = `${lead.topic.label} led at ${percent(lead.share)}% of tagged insights, ${movement(lead.trend, lead.share, before.shares[leadIndex]!)}.`;
  const secondLine = `${second.topic.label} followed at ${percent(second.share)}%, ${movement(second.trend, second.share, before.shares[secondIndex]!)}.`;

  const toneShift = facts.tone - before.tone;
  const toneLine = `Overall tone was ${toneLabel(facts.tone).toLowerCase()} at ${signed(facts.tone)}, ${
    Math.abs(toneShift) < 0.04 ? 'unchanged from' : toneShift > 0 ? 'warmer than' : 'cooler than'
  } the ${prior}.`;

  // A longer period says which of its months had nothing recorded.
  const gapLine =
    facts.gaps.length > 0
      ? `Nothing was logged in ${facts.gaps
          .map((month) => `${long[fromMonthIndex(month).month - 1]!} ${fromMonthIndex(month).year}`)
          .join(' or ')}, so these figures rest on the other months.`
      : null;

  // Shorter spans report their event in full; longer spans keep the most recent ones.
  const shown = facts.events.slice(-2).map((event) => {
    const { year, month } = fromMonthIndex(event.month);
    return period.level === 'month' ? event.text : `In ${long[month - 1]!} ${year}, ${lowerFirst(event.text)}`;
  });

  const progress = period.partial
    ? `This period is still in progress: figures run through ${formatDay(period.endDay, { locale: 'en' })} and will move as more is logged.`
    : null;
  const regional = dataset.regional[(period.startDay + period.monthCount) % dataset.regional.length]!;

  // Sentences in reading order, each with a priority. Lower priority goes first when the text runs long.
  const parts: { text: string; keep: number }[] = [
    { text: opener, keep: 10 },
    ...(measureLine ? [{ text: measureLine, keep: 8 }] : []),
    ...(gapLine ? [{ text: gapLine, keep: 7 }] : []),
    { text: leadLine, keep: 10 },
    { text: pick(lead.topic, lead.trend), keep: 9 },
    { text: secondLine, keep: 8 },
    { text: pick(second.topic, second.trend), keep: 4 },
    ...shown.map((text, index) => ({ text, keep: index === shown.length - 1 ? 7 : 3 })),
    { text: toneLine, keep: 8 },
    { text: regional, keep: 2 },
    ...(progress ? [{ text: progress, keep: 9 }] : []),
    { text: lead.topic.watch, keep: 6 },
  ];

  const count = () => parts.reduce((sum, part) => sum + words(part.text), 0);
  while (count() > 198) {
    const weakest = parts.reduce((low, part) => (part.keep < low.keep ? part : low));
    if (weakest.keep >= 8) break;
    parts.splice(parts.indexOf(weakest), 1);
  }
  // When the text runs short, say more: the third theme first, then how the figures were counted.
  const thirdLine = third ? `${third.topic.label} accounted for a further ${percent(third.share)}%.` : null;
  if (thirdLine && count() < 152) {
    const after = parts.findIndex((part) => part.text === toneLine);
    parts.splice(after, 0, { text: thirdLine, keep: 1 });
  }
  for (const filler of [dataset.method, ...dataset.extras]) {
    if (count() >= 152) break;
    if (count() + words(filler) > 198) continue;
    parts.splice(parts.length - 1, 0, { text: filler, keep: 1 });
  }

  // Two paragraphs: what happened, then what it means.
  const split = parts.findIndex((part) => part.text === toneLine);
  const first = parts.slice(0, split).map((part) => part.text).join(' ');
  const rest = parts.slice(split).map((part) => part.text).join(' ');

  return {
    id: period.id,
    headline: headlineFor(dataset, period, facts, ranked),
    summary: `${first}\n\n${rest}`,
    metrics: {
      stats: [
        { label: capitalise(records), value: facts.interactions, change, icon: 'notes' },
        { label: capitalise(dataset.people), value: facts.people, change: changeOf(facts.people, before.people), icon: 'people' },
        { label: capitalise(dataset.places), value: facts.places, icon: 'places' },
      ],
      sentiment: {
        score: Math.round(facts.tone * 100) / 100,
        distribution: toneBands(facts.tone, period.startDay),
      },
      ...seriesFor(dataset, period, currentMonth),
      trend: trendFor(dataset, period, currentMonth),
      themes: ranked.slice(0, 4).map((entry) => ({ label: entry.topic.label, share: entry.share, trend: entry.trend })),
      figures: [
        'figures' in reporting
          ? { title: reporting.figureTitle, items: facts.measures }
          : engagementFor(reporting.person, facts, before, period.startDay),
      ],
      breakdowns: coverageFor(dataset, facts, period.startDay),
    },
    // For the host's own panel: what the summary was generated from.
    extra: domain ? { method: dataset.method } : {
      notes: Math.round(facts.interactions * 1.08),
      authors: clamp(Math.round(Math.sqrt(facts.interactions) * 0.9), 1, 14),
      untagged: Math.round(facts.interactions * 0.08),
    },
  };
}

function lowerFirst(text: string): string {
  // Keep acronyms and proper nouns as written.
  const firstWord = text.split(' ')[0] ?? '';
  if (firstWord === firstWord.toUpperCase() || /^[A-Z][a-z]+[A-Z-]/.test(firstWord)) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
