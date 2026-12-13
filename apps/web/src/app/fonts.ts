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
 * Two weights only (decision 0010): each file is about 45 KB and all of them load
 * before the first paint of an Arabic page. Browsers show 500 with the 400 file
 * and 600 with the 700 file (CSS font matching), without synthesizing bold.
 */
export const plexArabic = localFont({
  src: [
    { path: "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2", weight: "400" },
    { path: "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff2", weight: "700" },
  ],
  style: "normal",
  display: "swap",
  // Not preloaded: English pages would otherwise download all four Arabic files.
  // Arabic pages still load them as soon as the stylesheet uses the font.
  preload: false,
  variable: "--font-plex-arabic",
});
