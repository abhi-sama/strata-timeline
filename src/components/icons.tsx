import type { ReactNode } from 'react';

/** Icons are drawn here, in one 16px grid and one stroke, so the component needs no icon package. */
function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      className="strata-icon"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={size > 16 ? 1.35 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const ChevronLeft = () => (
  <Icon>
    <path d="M9.75 3.5 5.25 8l4.5 4.5" />
  </Icon>
);

export const ChevronRight = () => (
  <Icon>
    <path d="M6.25 3.5 10.75 8l-4.5 4.5" />
  </Icon>
);

export const Plus = () => (
  <Icon>
    <path d="M8 3.25v9.5M3.25 8h9.5" />
  </Icon>
);

export const Minus = () => (
  <Icon>
    <path d="M3.25 8h9.5" />
  </Icon>
);

export const Calendar = () => (
  <Icon>
    <rect x="2.25" y="3.25" width="11.5" height="10.5" rx="2" />
    <path d="M2.25 6.75h11.5M5.5 1.75v3M10.5 1.75v3" />
  </Icon>
);

export const Sliders = () => (
  <Icon>
    <path d="M2.25 4.75h5.5M11.25 4.75h2.5M2.25 11.25h2.5M8.25 11.25h5.5" />
    <circle cx="9.5" cy="4.75" r="1.75" />
    <circle cx="6.5" cy="11.25" r="1.75" />
  </Icon>
);

export const TrendUp = () => (
  <Icon>
    <path d="M4 12 12 4M6.5 4H12v5.5" />
  </Icon>
);

export const TrendDown = () => (
  <Icon>
    <path d="M4 4l8 8M6.5 12H12V6.5" />
  </Icon>
);

export const TrendFlat = () => (
  <Icon>
    <path d="M3 8h10M9.5 4.5 13 8l-3.5 3.5" />
  </Icon>
);

export const Retry = () => (
  <Icon>
    <path d="M13.25 8a5.25 5.25 0 1 1-1.6-3.77" />
    <path d="M13.5 2.5v3.25h-3.25" />
  </Icon>
);

export const Close = () => (
  <Icon>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Icon>
);

export const ChevronDown = () => (
  <Icon>
    <path d="M3.5 6.25 8 10.75l4.5-4.5" />
  </Icon>
);

export const ChevronUp = () => (
  <Icon>
    <path d="M3.5 9.75 8 5.25l4.5 4.5" />
  </Icon>
);

/** The icons a count on a card can carry, drawn a little larger and lighter than control icons. */
export const FIGURE_ICONS = {
  notes: (
    <Icon size={18}>
      <path d="M4 1.75h5.25l3 3v9.5H4z" />
      <path d="M9.25 1.75v3h3M6 8h4.25M6 10.75h4.25" />
    </Icon>
  ),
  people: (
    <Icon size={18}>
      <circle cx="6" cy="5.25" r="2.5" />
      <path d="M1.5 13.75c.3-2.6 2.1-4 4.5-4s4.2 1.4 4.5 4" />
      <path d="M10.5 3a2.4 2.4 0 0 1 0 4.5M12.25 9.9c1.3.6 2.1 1.9 2.25 3.85" />
    </Icon>
  ),
  places: (
    <Icon size={18}>
      <path d="M2.75 14.25V2.75h6.5v11.5M9.25 6.25h4v8M1.5 14.25h13" />
      <path d="M5 5.25h2M5 7.75h2M5 10.25h2M11.25 8.75v.01M11.25 11.25v.01" />
    </Icon>
  ),
  messages: (
    <Icon size={18}>
      <path d="M2 3.25h12v8.5H8.5L5 14.5v-2.75H2z" />
      <path d="M5 6.5h6M5 8.75h3.5" />
    </Icon>
  ),
  calendar: (
    <Icon size={18}>
      <rect x="2.25" y="3.25" width="11.5" height="10.5" rx="2" />
      <path d="M2.25 6.75h11.5M5.5 1.75v3M10.5 1.75v3" />
    </Icon>
  ),
  chart: (
    <Icon size={18}>
      <path d="M2.25 13.75h11.5M4.5 11.25V8M8 11.25V4.5M11.5 11.25V6.5" />
    </Icon>
  ),
} as const;
