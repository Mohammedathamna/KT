import localFont from "next/font/local";

/**
 * Brand fonts (decision 0007), self-hosted from the @fontsource packages (decision 0009):
 * no request to a third-party font service at build time or in the browser.
 */

/** Inter, variable weight, Latin subset. */
export const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
});

/**
 * IBM Plex Sans Arabic, Arabic subset only: Latin characters on Arabic pages
 * fall back to Inter (see globals.css), so both scripts look consistent.
 */
export const plexArabic = localFont({
  src: [
    { path: "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2", weight: "400" },
    { path: "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-500-normal.woff2", weight: "500" },
    { path: "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-600-normal.woff2", weight: "600" },
    { path: "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff2", weight: "700" },
  ],
  style: "normal",
  display: "swap",
  // Not preloaded: English pages would otherwise download all four Arabic files.
  // Arabic pages still load them as soon as the stylesheet uses the font.
  preload: false,
  variable: "--font-plex-arabic",
});
