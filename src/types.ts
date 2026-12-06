import type { ReactNode } from 'react';
import type { HierarchyLevel, Period, PeriodLevel, PeriodTree, RangeValue } from './lib/periods';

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

export type Trend = 'up' | 'down' | 'flat';

/** A labelled value, optionally with its change against the previous period. */
export interface Figure {
  label: string;
  value: number | string;
  /** Change against the previous period as a fraction: 0.12 is up 12%. */
  change?: number;
}

/** Optional measures shown beside a summary. Every part is independent. */
export interface PeriodMetrics {
  /** A short row of headline counts. */
  stats?: Figure[];
  sentiment?: {
    /** Where the period sits between negative (-1) and positive (+1). */
    score: number;
    label?: string;
    /** How the period divides across named bands, lowest band first. Shares are 0 to 1. */
    distribution?: { label: string; share: number }[];
  };
  /** Volume over the period, drawn as a column chart. */
  series?: { label: string; points: { label: string; value: number }[] };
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
  metrics?: PeriodMetrics;
  /** Relative volume of the period, any non-negative number. Drawn in the rail. */
  activity?: number;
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
 * One block of the summary area. The built-in panels are ordinary values of
 * this type, so a host can reorder them, leave some out or add its own.
 */
export interface TimelinePanel {
  id: string;
  /** Heading above the panel. Omit when the panel draws its own headings. */
  title?: string | ((context: PanelContext) => string | undefined);
  /** Return false to leave the panel out for a period. Defaults to always shown. */
  when?(context: PanelContext): boolean;
  render(context: PanelContext): ReactNode;
  /** `aside` (default) sits beside the text; `below` sits under it at reading width. */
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
  /** Ground of the rail. */
  paper2?: string;
  /** Raised surfaces: rail blocks, popovers. */
  surface?: string;
  line?: string;
  /** Control boundaries. Needs 3:1 against the grounds. */
  lineStrong?: string;
  ink?: string;
  ink2?: string;
  ink3?: string;
  /** The selected period, today, and the leading value in charts. */
  accent?: string;
  /** Accent used as text on the grounds. Needs 4.5:1. */
  accentInk?: string;
  /** Text on the accent. Needs 4.5:1. */
  onAccent?: string;
  /** Tint behind the selected period's lineage. */
  accentWash?: string;
  accentLine?: string;
  font?: string;
}

export interface SummaryRequest {
  /** The range the reader chose. */
  range: RangeValue;
  /** The periods that still need a summary, ordered so each comes after the periods it is built from. */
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
 */
export type SummaryLoader = (
  request: SummaryRequest,
  deliver: (summaries: PeriodSummary[]) => void,
) => Promise<PeriodSummary[] | void>;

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
  showMeasures: boolean;
  /** Draw the rail's levels in depth. Always flat when the reader prefers reduced motion. */
  depth: boolean;
  theme: ThemeChoice;
}

export interface TimelineLabels {
  levels: Record<PeriodLevel, string>;
  levelsPlural: Record<HierarchyLevel, string>;
  sentimentLow: string;
  sentimentHigh: string;
}
