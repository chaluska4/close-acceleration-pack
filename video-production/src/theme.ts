// Colin Haluska brand palette (from the brief) + app-window geometry.
export const C = {
  navy: "#080E19",
  slate: "#111C2D",
  gold: "#D6B477",
  offWhite: "#F5F6F8",
  white: "#FFFFFF",
  muted: "#97A1B3",
  // financial performance only
  good: "#3FA66B",
  bad: "#E0605A",
};

export const SERIF = "'Playfair Display', Georgia, serif";
export const SANS = "Inter, 'Helvetica Neue', Arial, sans-serif";

export const FPS = 30;
export const DURATION = 60 * FPS;

// The real app is captured at 1440x810 CSS px (16:9) @2x. In the video it is
// shown inside a 1536x864 window, leaving a consistent caption band below.
export const VIEW = { w: 1440, h: 810 };
export const WIN = { x: 192, y: 50, w: 1536, h: 864 };
export const S0 = WIN.w / VIEW.w; // 1.0667: content px -> window px at zoom 1
export const CAPTION_Y = 914; // caption band: 914..1080
