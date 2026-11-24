import React from 'react';

export type IconProps = {
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: React.CSSProperties;
  filled?: boolean;
};

const Svg = ({ size = 20, strokeWidth = 1.6, className, style, children, fill = 'none' }: IconProps & { children: React.ReactNode; fill?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill}
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={style}
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

export const Mic = (p: IconProps) => (
  <Svg {...p}><path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3Z" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" /><path d="M12 18v3" /><path d="M8.5 21h7" /></Svg>
);
export const Search = (p: IconProps) => (
  <Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></Svg>
);
export const Book = (p: IconProps) => (
  <Svg {...p}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" /><path d="M19 18v3H6.5A2.5 2.5 0 0 1 4 18.5" /></Svg>
);
export const Cycle = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="8" strokeDasharray="2 3" /><circle cx="12" cy="12" r="3" /><circle cx="12" cy="4" r="1.4" fill="currentColor" stroke="none" /></Svg>
);
export const Heart = ({ filled, ...p }: IconProps) => (
  <Svg {...p} fill={filled ? 'currentColor' : 'none'}><path d="M12 20s-7-4.35-7-9.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7 3.2c0 4.85-7 9.2-7 9.2Z" /></Svg>
);
export const Sun = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Svg>
);
export const Moon = (p: IconProps) => (
  <Svg {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></Svg>
);
export const Close = (p: IconProps) => (
  <Svg {...p}><path d="m6 6 12 12M18 6 6 18" /></Svg>
);
export const ArrowRight = (p: IconProps) => (
  <Svg {...p}><path d="M4 12h15" /><path d="m13 6 6 6-6 6" /></Svg>
);
export const Sparkle = (p: IconProps) => (
  <Svg {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M17.7 6.3l-2.5 2.5M8.8 15.2l-2.5 2.5" /></Svg>
);
export const Info = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5" /><circle cx="12" cy="8" r="0.9" fill="currentColor" stroke="none" /></Svg>
);
export const Play = (p: IconProps) => (
  <Svg {...p}><path d="M8 5.5 18.5 12 8 18.5V5.5Z" /></Svg>
);
export const Stop = (p: IconProps) => (
  <Svg {...p}><rect x="6.5" y="6.5" width="11" height="11" rx="1.6" /></Svg>
);
export const Clock = (p: IconProps) => (
  <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>
);
export const Layers = (p: IconProps) => (
  <Svg {...p}><path d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z" /><path d="m4 12 8 4.5 8-4.5" /><path d="m4 16.5 8 4.5 8-4.5" /></Svg>
);
export const External = (p: IconProps) => (
  <Svg {...p}><path d="M14 5h5v5" /><path d="M19 5 11 13" /><path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4" /></Svg>
);
export const Trash = (p: IconProps) => (
  <Svg {...p}><path d="M4 7h16" /><path d="M9 7V4.5h6V7" /><path d="M6 7l1 12.5h10L18 7" /></Svg>
);

export const Logo = ({ size = 34 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <defs>
      <radialGradient id="logo-g" cx="50%" cy="45%" r="62%">
        <stop offset="0%" stopColor="#3a2216" /><stop offset="100%" stopColor="#120d0b" />
      </radialGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#logo-g)" />
    <circle cx="32" cy="32" r="19" fill="none" stroke="#f0a63c" strokeOpacity=".55" strokeWidth="1.4" />
    <circle cx="32" cy="32" r="24" fill="none" stroke="#f0a63c" strokeOpacity=".28" strokeWidth=".9" />
    {Array.from({ length: 7 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
      return (
        <circle
          key={i}
          cx={32 + Math.cos(a) * 19}
          cy={32 + Math.sin(a) * 19}
          r={i === 0 ? 2.8 : 1.5}
          fill={i === 0 ? '#f7efe4' : '#f0a63c'}
          fillOpacity={i === 0 ? 1 : 0.9}
        />
      );
    })}
    <circle cx="32" cy="32" r="4.6" fill="#c2562f" />
  </svg>
);
