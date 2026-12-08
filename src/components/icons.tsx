/** Hand-drawn 24px stroke icons — no icon library, tiny bundle. */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
});

export const IconFlame = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M12 3c1.5 3-1 4.5-1 7a3 3 0 0 0 6 0c0-1-.3-2-1-3 3 1.5 4 4.2 4 7a7 7 0 0 1-14 0c0-3.5 2-6.5 4-8.5C11.4 4.4 12 3.7 12 3z" />
    <path d="M12 21a3.5 3.5 0 0 1-3.5-3.5c0-1.8 1.6-2.9 3.5-5.5 1.9 2.6 3.5 3.7 3.5 5.5A3.5 3.5 0 0 1 12 21z" />
  </svg>
);

export const IconCalendar = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
    <path d="M7 14h3v3H7z" fill="currentColor" stroke="none" />
  </svg>
);

export const IconChart = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 20V4M4 20h16" />
    <path d="M7 15l4-6 3 3 5-7" />
  </svg>
);

export const IconTrophy = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" />
    <path d="M7 6H4a3 3 0 0 0 3 5M17 6h3a3 3 0 0 1-3 5" />
  </svg>
);

export const IconGear = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.8v2.4M12 18.8v2.4M4.2 12H2m20 0h-2.2M5.5 5.5 4 4m16 16-1.5-1.5M4 20l1.5-1.5M20 4l-1.5 1.5" />
  </svg>
);

export const IconCheck = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} strokeWidth={2.4} {...p}>
    <path d="M4.5 12.5l5 5 10-11" />
  </svg>
);

export const IconPlus = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} strokeWidth={2.2} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconMinus = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} strokeWidth={2.2} {...p}>
    <path d="M5 12h14" />
  </svg>
);

export const IconX = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const IconChevron = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);

export const IconChevronDown = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const IconSkip = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M5 5l8 7-8 7V5z" fill="currentColor" stroke="none" />
    <path d="M17 5v14" />
  </svg>
);

export const IconPause = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M9 5v14M15 5v14" strokeWidth={2.4} />
  </svg>
);

export const IconPlay = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M7 4.8v14.4L19 12 7 4.8z" fill="currentColor" stroke="none" />
  </svg>
);

export const IconSwap = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 8h13l-3-3M20 16H7l3 3" />
  </svg>
);

export const IconTrash = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
  </svg>
);

export const IconPencil = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3" />
  </svg>
);

export const IconDownload = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />
  </svg>
);

export const IconUpload = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M12 15V3M7 8l5-5 5 5M4 20h16" />
  </svg>
);

export const IconClock = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7v5l3.5 2" />
  </svg>
);

export const IconBolt = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M13 2 5 13h6l-1 9 8-11h-6l1-9z" />
  </svg>
);

export const IconScale = ({ size = 22, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8v4M9 12h6" />
  </svg>
);

/** The H monogram as inline SVG (boot, empty states, PR badge fallback). */
export const Monogram = ({ size = 96, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false" {...p}>
    <defs>
      <linearGradient id="hp-mono-g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FF5CA0" />
        <stop offset="1" stopColor="#FF2D78" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="14" fill="#17171C" />
    <rect x="1" y="1" width="62" height="62" rx="13" fill="#0C0C11" />
    <rect x="16" y="9" width="8" height="46" fill="url(#hp-mono-g)" />
    <rect x="40" y="9" width="8" height="46" fill="url(#hp-mono-g)" />
    <polygon points="12,25 52,25 52,33 32,47 12,33" fill="url(#hp-mono-g)" />
  </svg>
);
