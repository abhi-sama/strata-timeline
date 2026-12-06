import { useId } from 'react';

const WIDTH = 100;
const HEIGHT = 32;
/** Room above the highest point, so the stroke is never clipped. */
const HEADROOM = 3;

/** A smooth path through the points: each segment is a cubic whose handles follow the neighbouring points. */
function smoothPath(points: { x: number; y: number }[]): string {
  let path = `M${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const before = points[Math.max(index - 1, 0)]!;
    const from = points[index]!;
    const to = points[index + 1]!;
    const after = points[Math.min(index + 2, points.length - 1)]!;
    const clampY = (y: number) => Math.min(Math.max(y, HEADROOM), HEIGHT);
    const c1 = { x: from.x + (to.x - before.x) / 6, y: clampY(from.y + (to.y - before.y) / 6) };
    const c2 = { x: to.x - (after.x - from.x) / 6, y: clampY(to.y - (after.y - from.y) / 6) };
    path += ` C${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
  }
  return path;
}

interface SparklineProps {
  values: number[];
  /** What the curve shows, for assistive technology. */
  label?: string;
}

/**
 * A small area chart of volume over a period. It takes its colour from
 * `--tone`, so on a card it carries the card's sentiment.
 */
export function Sparkline({ values, label }: SparklineProps) {
  const gradientId = `strata-spark-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (values.length < 2) return null;
  const peak = Math.max(...values, 0);
  const floor = Math.min(...values, peak);
  // Drawn across its own range, so the shape shows; a series that barely moves is not blown up into one that does.
  const span = Math.max(peak - floor, peak * 0.12, 1e-9);
  const top = (peak + floor) / 2 + span / 2;
  const base = Math.max(0, top - span * 1.35);
  const points = values.map((value, index) => ({
    x: (index / (values.length - 1)) * WIDTH,
    y: HEIGHT - 6 - ((value - base) / (top - base)) * (HEIGHT - 6 - HEADROOM),
  }));
  const line = smoothPath(points);
  return (
    <svg
      className="strata-spark"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--tone)" stopOpacity="0.34" />
          <stop offset="1" stopColor="var(--tone)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`} fill={`url(#${gradientId})`} />
      <path className="strata-spark-line" d={line} />
    </svg>
  );
}
