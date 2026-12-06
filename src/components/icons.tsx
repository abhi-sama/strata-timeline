import type { ReactNode } from 'react';

/** Icons are drawn here, in one 16px grid and one stroke, so the component needs no icon package. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="strata-icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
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
