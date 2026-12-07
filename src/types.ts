import type { ReactNode } from 'react';
import type { Availability } from './lib/generation';
import type { HierarchyLevel, Period, PeriodLevel, PeriodTree, RangeValue } from './lib/periods';
import type { Tone } from './lib/sentiment';

export type { IsoDate } from './lib/dates';
export type {
  Alignment,
  HierarchyLevel,
  Period,
  PeriodLevel,
  PeriodTree,
  RangePreset,
  RangeValue,
} from './lib/periods';

export type { Tone } from './lib/sentiment';
export type { Availability, WaitEstimate } from './lib/generation';

export type Trend = 'up' | 'down' | 'flat';

/** The icons a count can be drawn with. Anything else can be passed as a node. */
export type FigureIcon = 'notes' | 'people' | 'places' | 'messages' | 'calendar' | 'chart';

/** A labelled value, optionally with its change against the previous period. */
export interface Figure {
  label: string;
  value: number | string;
  /** Change against the previous period as a fraction: 0.12 is up 12%. */
  change?: number;
  /** Drawn beside the value on a card: one of the built-in icons, or a node of your own. */
  icon?: FigureIcon | ReactNode;
}

/** Optional measures shown on a period's card and in its detail. Every part is independent. */
export interface PeriodMetrics {
  /** A short row of headline counts. */
  stats?: Figure[];
  sentiment?: {
    /** Where the period sits between negative (-1) and positive (+1). */
    score: number;
    /** The words for this sentiment, such as "Cautiously positive". Defaults to the tone's name. */
    label?: string;
    /** The colour family. Defaults to the score: positive from +0.15, negative from -0.15, mixed between. */
    tone?: Tone;
    /** How the period divides across named bands, most negative band first. Shares are 0 to 1. */
    distribution?: { label: string; share: number }[];
  };
  /** Volume over the period, drawn as a column chart in the detail. */
  series?: { label: string; points: { label: string; value: number }[] };
  /** A finer curve of the same volume for the card's sparkline. Defaults to the series. */
  trend?: { label?: string; points: number[] };
  /** Key themes with their share (0 to 1) and direction of change. */
  themes?: { label: string; share?: number; trend?: Trend }[];
  /** Groups of labelled figures, each under its own title. */
  figures?: { title: string; items: Figure[] }[];
  /** Ranked breakdowns, drawn as labelled bars, largest first. */
  breakdowns?: { title: string; items: { label: string; value: number }[] }[];
}

/** What the host returns for one period. */
export interface PeriodSummary {
  /** The identifier of the period this summary belongs to. */
  id: string;
  /** One line that says what the period was about. */
  headline?: string;
  /** The summary text. Blank lines separate paragraphs. */
  summary?: string;
  /**
   * The period has no data. `summary`, when given, is shown as the reason.
   * A period with neither `summary` nor `empty` is treated as empty too.
   */
  empty?: boolean;
  /**
   * Where the summary stands, when the host has no text to return for the
   * period: `not-generated`, `generating`, `no-data` or `failed`. Leave it out
   * for a summary that is here; `available` is assumed.
   */
  availability?: Availability;
  metrics?: PeriodMetrics;
  /** Anything else the host wants its own panels to read. */
  extra?: Record<string, unknown>;
}

/** What a panel is given to draw from. */
export interface PanelContext {
  period: Period;
  summary: PeriodSummary;
  tree: PeriodTree;
  labels: TimelineLabels;
  locale: string | undefined;
  /** Moves the timeline to another period. */
  selectPeriod(period: Period): void;
}

/**
 * One block of the selected period's detail. The built-in panels are ordinary
 * values of this type, so a host can reorder them, leave some out or add its own.
 */
export interface TimelinePanel {
  id: string;
  /** Heading above the panel. Omit when the panel draws its own headings. */
  title?: string | ((context: PanelContext) => string | undefined);
  /** Return false to leave the panel out for a period. Defaults to always shown. */
  when?(context: PanelContext): boolean;
  render(context: PanelContext): ReactNode;
  /** `aside` (default) joins the measures beside the text; `below` sits under the text at reading width. */
  placement?: 'aside' | 'below';
}

/**
 * Colour and type tokens a host can set. Each is a CSS custom property of the
 * same name with a `--strata-` prefix, so they can also be set in a stylesheet.
 * Use `light-dark(a, b)` to give a token different values in the two schemes.
 */
export interface TimelineTokens {
  /** Main ground. */
  paper?: string;
  /** Quiet fills: chips, tracks, hover. */
  paper2?: string;
  /** Raised surfaces: cards, the toolbar, popovers. */
  surface?: string;
  line?: string;
  /** Control boundaries. Needs 3:1 against the grounds. */
  lineStrong?: string;
  ink?: string;
  ink2?: string;
  ink3?: string;
  /** The selected period and the chosen control. Text sits on it, so it needs 4.5:1 against `onAccent`. */
  accent?: string;
  /** Accent used as text and icons on the grounds. Needs 4.5:1. */
  accentInk?: string;
  /** Text on the accent. Needs 4.5:1. */
  onAccent?: string;
  /** Tint of the selected card and of the window on the timeline. */
  accentWash?: string;
  /** Edge of accent-tinted shapes. */
  accentLine?: string;
  /** Positive sentiment, wherever it appears. Needs 3:1 against the surfaces. */
  positive?: string;
  /** Mixed or neutral sentiment. */
  mixed?: string;
  /** Negative sentiment. Needs 3:1 against the surfaces. */
  negative?: string;
  /** Typeface for text and controls. */
  font?: string;
  /** Typeface for period titles, headlines and figures. */
  fontDisplay?: string;
}

export interface SummaryRequest {
  /** The range the reader chose. */
  range: RangeValue;
  /**
   * The periods asked for, ordered so each comes after the periods it is built
   * from. For `onRequestSummaries` they are the periods the component knows
   * nothing about yet; for `onGenerateSummaries`, the periods to generate.
   */
  periods: Period[];
  /** Every period in the range, with the hierarchy that joins them. */
  tree: PeriodTree;
  /** The source the reader chose, when the host offers more than one. */
  sourceId: string | undefined;
  /** Aborted when the request is no longer wanted. */
  signal: AbortSignal;
}

/**
 * Asks the host for summaries. Deliver them as they become available by
 * calling `deliver`, or return them all when the promise resolves, or both.
 * Reject to report a failure.
 *
 * The same shape serves both requests. `onRequestSummaries` reads what
 * exists: it may answer a period with an `availability` in place of a
 * summary. `onGenerateSummaries` is only called when the reader asks for it,
 * and produces the periods it is given.
 */
export type SummaryLoader = (
  request: SummaryRequest,
  deliver: (summaries: PeriodSummary[]) => void,
) => Promise<PeriodSummary[] | void>;

/** What the empty state of a range is given, for a host that offers an action there. */
export interface EmptyRangeContext {
  range: RangeValue;
  tree: PeriodTree;
  sourceId: string | undefined;
}

export interface TimelineSource {
  id: string;
  label: string;
  description?: string;
}

export type Density = 'comfortable' | 'compact';
export type ThemeChoice = 'system' | 'light' | 'dark';

export interface TimelineOptions {
  /** The level a range opens at. */
  openingLevel: HierarchyLevel;
  alignment: 'calendar' | 'rolling';
  includeCurrentMonth: boolean;
  density: Density;
  /** Sentiment, counts, themes and charts on the cards and in the detail. */
  showMeasures: boolean;
  /** Start cards with their complete summaries available to scroll. */
  showFullCardSummaries?: boolean;
  /** The selected period's full summary, open under the cards. */
  showDetail: boolean;
  /** Light unless the reader chooses otherwise. */
  theme: ThemeChoice;
}

export interface TimelineLabels {
  levels: Record<PeriodLevel, string>;
  levelsPlural: Record<HierarchyLevel, string>;
  /** Names of the three tones, used when a sentiment has no label of its own. */
  tones: Record<Tone, string>;
}
