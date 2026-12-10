/**
 * Keep Track design tokens.
 *
 * Source of truth for brand values in code. The palette comes from
 * docs/brand/brand-identity-board.png (decision 0007). `tokens.css` exposes the
 * same values to Tailwind CSS; a test keeps the two files in sync.
 */

export const colors = {
  /** Deep Navy: primary brand color, dark sections, main text on light backgrounds. */
  navy: "#0B1F44",
  /** Electric Blue: primary actions (buttons, links). */
  blue: "#2563EB",
  /** Cyan: secondary highlights. Not for text on light backgrounds (contrast too low). */
  cyan: "#06B6D4",
  /** Soft Gray: light section background. */
  grayLight: "#F1F5F9",
  /** Slate: secondary text on white. */
  slate: "#64748B",
  white: "#FFFFFF",
  /**
   * Error: validation and error messages only. Functional color, not part of the brand
   * palette (decision 0009). Never the only signal: always paired with text.
   */
  error: "#B91C1C",
} as const;

export type ColorName = keyof typeof colors;

export const fonts = {
  /** English (LTR). */
  en: "Inter",
  /** Arabic (RTL). */
  ar: "IBM Plex Sans Arabic",
} as const;

/** WCAG 2.2 minimum contrast ratios. */
export const contrastLevels = {
  /** Normal body text (AA). */
  text: 4.5,
  /** Large text (at least 24px, or 18.66px bold) and UI components (AA). */
  largeTextOrUi: 3,
} as const;

export type ContrastUse = keyof typeof contrastLevels;

export interface ColorPair {
  foreground: ColorName;
  background: ColorName;
  use: ContrastUse;
}

/**
 * Color combinations approved for use. Every pair is checked in tests against
 * the WCAG level of its intended use. Add a pair here before using it in UI.
 */
export const approvedPairs: readonly ColorPair[] = [
  { foreground: "navy", background: "white", use: "text" },
  { foreground: "navy", background: "grayLight", use: "text" },
  { foreground: "white", background: "navy", use: "text" },
  { foreground: "grayLight", background: "navy", use: "text" },
  { foreground: "slate", background: "white", use: "text" },
  { foreground: "white", background: "blue", use: "text" },
  { foreground: "blue", background: "white", use: "text" },
  { foreground: "blue", background: "grayLight", use: "text" },
  { foreground: "cyan", background: "navy", use: "text" },
  { foreground: "navy", background: "cyan", use: "text" },
  { foreground: "error", background: "white", use: "text" },
  { foreground: "error", background: "grayLight", use: "text" },
  { foreground: "slate", background: "grayLight", use: "largeTextOrUi" },
  { foreground: "blue", background: "navy", use: "largeTextOrUi" },
  { foreground: "slate", background: "navy", use: "largeTextOrUi" },
];

/**
 * Combinations that must not be used for text, with the reason.
 * Kept explicit so reviewers can see why they are missing above.
 */
export const disallowedTextPairs: readonly (Omit<ColorPair, "use"> & { reason: string })[] = [
  { foreground: "cyan", background: "white", reason: "Contrast about 2.4:1, below every WCAG level for text." },
  { foreground: "cyan", background: "grayLight", reason: "Contrast below 3:1." },
  {
    foreground: "slate",
    background: "grayLight",
    reason: "Contrast about 4.3:1: allowed for large text only, not for body text.",
  },
];

function channelToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance as defined by WCAG. Accepts `#RRGGBB`. */
export function relativeLuminance(hex: string): number {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const [r, g, b] = [match[1], match[2], match[3]].map((part) =>
    channelToLinear(Number.parseInt(part ?? "0", 16)),
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two `#RRGGBB` colors (1 to 21). */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
