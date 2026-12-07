import * as Popover from '@radix-ui/react-popover';
import { type CSSProperties, type FormEvent, type ReactNode, useId, useState } from 'react';
import { type IsoDate, dayToIso, isoToDay, parseIso } from '../lib/dates';
import { formatDayRange } from '../lib/format';
import {
  HIERARCHY_LEVELS,
  type HierarchyLevel,
  RANGE_PRESETS,
  type RangePreset,
  type RangeValue,
} from '../lib/periods';
import type { TimelineLabels, TimelineOptions, TimelineSource } from '../types';
import { Calendar, Minus, Plus, Sliders } from './icons';

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Shown instead of the label when space is tight. The label stays the accessible name. */
  short?: string;
  disabled?: boolean;
  /** Marks the option as where things currently stand, without it being the choice. */
  current?: boolean;
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T | null;
  options: SegmentOption<T>[];
  onChange(value: T): void;
  /** Always show the short form. */
  compact?: boolean;
}

/** A single choice from a few options, all visible: a native radio group, styled. */
export function Segmented<T extends string>({ label, value, options, onChange, compact }: SegmentedProps<T>) {
  const name = useId();
  return (
    <div className="strata-segmented" role="radiogroup" aria-label={label} data-compact={compact || undefined}>
      {options.map((option) => (
        <label
          key={option.value}
          className="strata-segment"
          data-checked={option.value === value || undefined}
          data-disabled={option.disabled || undefined}
          data-current={option.current || undefined}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
          />
          <span className="strata-segment-full">
            {option.label}
            {option.current ? <span className="strata-sr-only"> (current)</span> : null}
          </span>
          {option.short ? (
            <span className="strata-segment-short" aria-hidden="true">
              {option.short}
            </span>
          ) : null}
        </label>
      ))}
    </div>
  );
}

const PRESET_NAMES: Record<RangePreset, string> = {
  '3m': '3 months',
  '6m': '6 months',
  '1y': '1 year',
  '2y': '2 years',
};

interface RangeControlProps {
  range: RangeValue;
  today: IsoDate;
  minDate: IsoDate;
  locale: string | undefined;
  container: HTMLElement | null;
  onChange(range: RangeValue): void;
}

export function RangeControl({ range, today, minDate, locale, container, onChange }: RangeControlProps) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const startId = useId();
  const endId = useId();
  const errorId = useId();
  const todayDay = isoToDay(today);
  const isCustom = range.kind === 'custom';

  const handleOpenChange = (next: boolean) => {
    if (next) {
      // Start from the range on screen, or the last 30 days.
      setStart(isCustom ? range.start : dayToIso(Math.max(todayDay - 29, isoToDay(minDate))));
      setEnd(isCustom ? range.end : today);
    }
    setOpen(next);
  };

  let problem: string | null = null;
  if (!parseIso(start) || !parseIso(end)) problem = 'Enter both dates.';
  else if (start > end) problem = 'The end date is before the start date. Choose an end date on or after the start.';
  else if (start < minDate) problem = `There is no history before ${formatDayRange(isoToDay(minDate), isoToDay(minDate), { locale })}.`;
  else if (end > today) problem = 'The end date is after today.';

  const apply = (nextStart: IsoDate, nextEnd: IsoDate) => {
    onChange({ kind: 'custom', start: nextStart, end: nextEnd });
    setOpen(false);
  };
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!problem) apply(start, end);
  };

  const minDay = isoToDay(minDate);
  const { year } = parseIso(today)!;
  const quick: { label: string; start: number }[] = [
    { label: 'Last 30 days', start: todayDay - 29 },
    { label: 'Last 90 days', start: todayDay - 89 },
    { label: 'Year to date', start: isoToDay(`${year}-01-01`) },
  ];

  return (
    <div className="strata-range">
      <Segmented
        label="Range"
        compact
        value={range.kind === 'preset' ? range.preset : null}
        options={RANGE_PRESETS.map((preset) => ({
          value: preset,
          label: PRESET_NAMES[preset],
          short: preset.toUpperCase(),
        }))}
        onChange={(preset) => onChange({ kind: 'preset', preset })}
      />
      <Popover.Root open={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger asChild>
          <button type="button" className="strata-button" data-active={isCustom || undefined} data-role="custom-range">
            <Calendar />
            <span className="strata-button-text">
              {isCustom ? formatDayRange(isoToDay(range.start), isoToDay(range.end), { locale }) : 'Custom'}
            </span>
            <span className="strata-sr-only">{isCustom ? ', custom range' : ' range'}</span>
          </button>
        </Popover.Trigger>
        <Popover.Portal container={container}>
          <Popover.Content className="strata-popover" side="bottom" align="start" sideOffset={10} collisionPadding={12}>
            <form onSubmit={handleSubmit} noValidate>
              <h3>Custom range</h3>
              <p className="strata-popover-note">One summary is written for exactly these dates.</p>
              <div className="strata-fields">
                <div className="strata-field">
                  <label htmlFor={startId}>From</label>
                  <input
                    id={startId}
                    type="date"
                    value={start}
                    min={minDate}
                    max={today}
                    aria-describedby={problem ? errorId : undefined}
                    aria-invalid={problem ? true : undefined}
                    onChange={(event) => setStart(event.target.value)}
                  />
                </div>
                <div className="strata-field">
                  <label htmlFor={endId}>To</label>
                  <input
                    id={endId}
                    type="date"
                    value={end}
                    min={minDate}
                    max={today}
                    aria-describedby={problem ? errorId : undefined}
                    aria-invalid={problem ? true : undefined}
                    onChange={(event) => setEnd(event.target.value)}
                  />
                </div>
              </div>
              <p id={errorId} className="strata-field-problem" role="status">
                {problem ?? ''}
              </p>
              <div className="strata-quick">
                {quick.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="strata-button"
                    data-variant="quiet"
                    onClick={() => apply(dayToIso(Math.max(item.start, minDay)), today)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="strata-popover-actions">
                <button type="submit" className="strata-button" data-variant="primary" aria-disabled={problem ? true : undefined}>
                  Show this range
                </button>
              </div>
            </form>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

interface LevelSwitchProps {
  levels: HierarchyLevel[];
  /** The level on screen. */
  active: HierarchyLevel | null;
  /** The level the reader pinned, or null while zoom decides. */
  pinned: HierarchyLevel | null;
  labels: TimelineLabels;
  onChange(level: HierarchyLevel | 'auto'): void;
}

const LEVEL_SHORT: Record<HierarchyLevel, string> = { month: 'Mo', quarter: 'Qtr', half: 'Half', year: 'Yr' };

/**
 * Level mode. Auto lets zoom choose the level and marks the one it has
 * reached; choosing a level pins it, so zoom only changes how many cards show.
 */
export function LevelSwitch({ levels, active, pinned, labels, onChange }: LevelSwitchProps) {
  const disabled = levels.length === 0;
  return (
    <Segmented<HierarchyLevel | 'auto'>
      label="Level"
      value={disabled ? null : (pinned ?? 'auto')}
      options={[
        { value: 'auto', label: 'Auto', short: 'Auto', disabled },
        ...HIERARCHY_LEVELS.map((level) => ({
          value: level,
          label: labels.levels[level],
          short: LEVEL_SHORT[level],
          disabled: !levels.includes(level),
          current: pinned === null && level === active,
        })),
      ]}
      onChange={onChange}
    />
  );
}

interface ZoomControlProps {
  /** Where the zoom is among its stops: 0 is the most detail. */
  position: number;
  /** The last stop: the least detail. */
  last: number;
  /** What the zoom shows, such as "4 months". */
  valueText: string;
  onStep(direction: 'in' | 'out'): void;
  onChange(position: number): void;
}

/** Zoom as one control: a step out, a slider across every stop, a step in. More detail is to the right. */
export function ZoomControl({ position, last, valueText, onStep, onChange }: ZoomControlProps) {
  const disabled = last <= 0;
  const value = last - Math.round(position);
  return (
    <div className="strata-zoom" role="group" aria-label="Zoom">
      <button
        type="button"
        className="strata-icon-button"
        aria-label="Zoom out"
        disabled={disabled || position > last - 0.5}
        onClick={() => onStep('out')}
      >
        <Minus />
      </button>
      <input
        type="range"
        className="strata-slider"
        aria-label="Zoom level"
        min={0}
        max={Math.max(last, 1)}
        step={1}
        value={disabled ? 1 : value}
        disabled={disabled}
        aria-valuetext={valueText}
        style={{ '--fill': disabled ? 1 : (last - position) / last } as CSSProperties}
        onChange={(event) => onChange(last - Number(event.target.value))}
      />
      <button
        type="button"
        className="strata-icon-button"
        aria-label="Zoom in"
        disabled={disabled || position < 0.5}
        onClick={() => onStep('in')}
      >
        <Plus />
      </button>
    </div>
  );
}

function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange(value: boolean): void }) {
  return (
    <label className="strata-switch">
      <span className="strata-switch-text">
        <span>{label}</span>
        {hint ? <span className="strata-switch-hint">{hint}</span> : null}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function OptionRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="strata-option">
      <span className="strata-option-label">{label}</span>
      {children}
    </div>
  );
}

interface OptionsMenuProps {
  options: TimelineOptions;
  labels: TimelineLabels;
  sources: TimelineSource[] | undefined;
  sourceId: string | undefined;
  container: HTMLElement | null;
  /** Controls of the host's own, after the component's. */
  extra: ReactNode;
  onChange(patch: Partial<TimelineOptions>): void;
  onSourceChange(id: string): void;
}

export function OptionsMenu({ options, labels, sources, sourceId, container, extra, onChange, onSourceChange }: OptionsMenuProps) {
  const sourceName = useId();
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" className="strata-icon-button" aria-label="Options" data-role="options">
          <Sliders />
        </button>
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content className="strata-popover strata-options" side="bottom" align="end" sideOffset={10} collisionPadding={12}>
          <h3>Options</h3>

          {sources && sources.length > 1 ? (
            <fieldset className="strata-sources">
              <legend>Source</legend>
              {sources.map((source) => (
                <label key={source.id} className="strata-source" data-checked={source.id === sourceId || undefined}>
                  <input
                    type="radio"
                    name={sourceName}
                    value={source.id}
                    checked={source.id === sourceId}
                    onChange={() => onSourceChange(source.id)}
                  />
                  <span>
                    <span className="strata-source-label">{source.label}</span>
                    {source.description ? <span className="strata-source-note">{source.description}</span> : null}
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          <OptionRow label="Open at">
            <Segmented
              label="Open at"
              value={options.openingLevel}
              options={HIERARCHY_LEVELS.map((level) => ({ value: level, label: labels.levels[level] }))}
              onChange={(openingLevel) => onChange({ openingLevel })}
            />
          </OptionRow>
          <OptionRow label="Group periods">
            <Segmented
              label="Group periods"
              value={options.alignment}
              options={[
                { value: 'calendar', label: 'By calendar' },
                { value: 'rolling', label: 'From range start' },
              ]}
              onChange={(alignment) => onChange({ alignment })}
            />
          </OptionRow>
          <OptionRow label="Density">
            <Segmented
              label="Density"
              value={options.density}
              options={[
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'compact', label: 'Compact' },
              ]}
              onChange={(density) => onChange({ density })}
            />
          </OptionRow>
          <OptionRow label="Theme">
            <Segmented
              label="Theme"
              value={options.theme}
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'system', label: 'System' },
              ]}
              onChange={(theme) => onChange({ theme })}
            />
          </OptionRow>

          <div className="strata-switches">
            <Switch
              label="Month in progress"
              hint="End the range with the current month"
              checked={options.includeCurrentMonth}
              onChange={(includeCurrentMonth) => onChange({ includeCurrentMonth })}
            />
            <Switch
              label="Measures"
              hint="Sentiment, counts, themes and charts"
              checked={options.showMeasures}
              onChange={(showMeasures) => onChange({ showMeasures })}
            />
            <Switch
              label="Full summaries in cards"
              hint="Start each card expanded"
              checked={options.showFullCardSummaries ?? false}
              onChange={(showFullCardSummaries) => onChange({ showFullCardSummaries })}
            />
            <Switch
              label="Full summary"
              hint="Open under the cards for the selected period"
              checked={options.showDetail}
              onChange={(showDetail) => onChange({ showDetail })}
            />
          </div>

          {extra ? <div className="strata-options-extra">{extra}</div> : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
