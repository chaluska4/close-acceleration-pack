// Icon family: 24px grid, 1.6 stroke, round
// caps and joins, outline only (no mixed filled/outline glyphs).

/** The official interlocking CH monogram (path copied from the local brand
 * asset video-production/public/brand/CH.svg, itself a copy of the portfolio
 * site's monogram; neither source is modified). */
export function Monogram({ className = "", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 114 100" className={className} fill="currentColor" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d="M74 3V28H71C68 14 60 7 48 7C29 7 18 24 18 50S29 93 48 93C61 93 69 85 72 71H75L74 90Q62 98 46 98C20 98 2 79 2 51C2 23 21 2 48 2Q58 2 68 6Q71 7 72 3Z M33 23H62V26Q53 26 53 32V47H90V15Q90 9 81 9V6H112V9Q103 9 103 15V85Q103 91 112 91V94H81V91Q90 91 90 85V53H53V68Q53 74 62 74V77H33V74Q41 74 41 68V32Q41 26 33 26Z" />
    </svg>
  );
}

const PATHS = {
  overview: ["M4 5.5A1.5 1.5 0 015.5 4h4A1.5 1.5 0 0111 5.5v4A1.5 1.5 0 019.5 11h-4A1.5 1.5 0 014 9.5z", "M13 5.5A1.5 1.5 0 0114.5 4h4A1.5 1.5 0 0120 5.5v4a1.5 1.5 0 01-1.5 1.5h-4A1.5 1.5 0 0113 9.5z", "M4 14.5A1.5 1.5 0 015.5 13h4a1.5 1.5 0 011.5 1.5v4A1.5 1.5 0 019.5 20h-4A1.5 1.5 0 014 18.5z", "M13 14.5a1.5 1.5 0 011.5-1.5h4a1.5 1.5 0 011.5 1.5v4a1.5 1.5 0 01-1.5 1.5h-4a1.5 1.5 0 01-1.5-1.5z"],
  variance: ["M4 20h16", "M7 16V9", "M12 16V5", "M17 16v-4"],
  close: ["M5 6.5A1.5 1.5 0 016.5 5h11A1.5 1.5 0 0119 6.5v12a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 015 18.5z", "M5 9.5h14", "M9 3.5v3", "M15 3.5v3", "M9.5 14.5l1.75 1.75L14.75 13"],
  reports: ["M7 3.5h7l4 4v11a2 2 0 01-2 2H7a2 2 0 01-2-2v-13a2 2 0 012-2z", "M14 3.5v4h4", "M8.5 12.5h7", "M8.5 16h4.5"],
  import: ["M12 4v10", "M8 10.5l4 4 4-4", "M4.5 15.5v2.5a2 2 0 002 2h11a2 2 0 002-2v-2.5"],
  scenarios: ["M5 7h9", "M18 7h1", "M5 17h1", "M10 17h9", "M14 5v4", "M8 15v4", "M5 12h4", "M13 12h6", "M11 10v4"],
  collapse: ["M15 6l-6 6 6 6"],
  menu: ["M4 7h16", "M4 12h16", "M4 17h16"],
  x: ["M6 6l12 12", "M18 6L6 18"],
  external: ["M14 5h5v5", "M19 5l-8 8", "M17 13.5V18a1.5 1.5 0 01-1.5 1.5h-9A1.5 1.5 0 015 18V8.5A1.5 1.5 0 016.5 7H11"],
  download: ["M12 4v11", "M7.5 11l4.5 4.5 4.5-4.5", "M5 19.5h14"],
  arrow: ["M5 12h14", "M13 6l6 6-6 6"],
  chevron: ["M9 6l6 6-6 6"],
  alert: ["M12 4l8.5 15h-17z", "M12 10v4", "M12 16.75v.01"],
  play: ["M8 5.5v13l10-6.5z"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  help: ["M12 21a9 9 0 100-18 9 9 0 000 18z", "M9.5 9.25a2.5 2.5 0 014.86.83c0 1.67-2.36 2.17-2.36 3.67", "M12 17v.01"],
  file: ["M7 3.5h7l4 4v11a2 2 0 01-2 2H7a2 2 0 01-2-2v-13a2 2 0 012-2z", "M14 3.5v4h4"],
  upload: ["M12 15V4", "M8 8l4-4 4 4", "M4.5 15.5v2.5a2 2 0 002 2h11a2 2 0 002-2v-2.5"],
  reset: ["M4.5 12a7.5 7.5 0 102.2-5.3", "M4.5 4.5v3.5H8"],
  info: ["M12 21a9 9 0 100-18 9 9 0 000 18z", "M12 11v5", "M12 8v.01"],
  filter: ["M4 6h16", "M7 12h10", "M10 18h4"],
  link: ["M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1", "M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1"],
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className = "", strokeWidth = 1.6 }: { name: IconName; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      {PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
