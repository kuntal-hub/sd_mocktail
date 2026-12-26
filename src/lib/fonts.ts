import { Tiro_Bangla } from "next/font/google";
import localFont from "next/font/local";

/**
 * Self-hosted fonts (DESIGN-SYSTEM §3.1, TYPE-01/02). Both families cover Bengali and Latin.
 * - Tiro Bangla: display (headlines, section titles, wordmark). Regular only for now; the italic is
 *   added when a public component uses it (D-083).
 * - Anek Bangla: interface and body, in the weights the design uses: 400 to 500 in one file, and 600
 *   (prices) in a file of its own that only pages with a price fetch. Its `tnum` feature gives true
 *   tabular digits (checked with HarfBuzz, D-083), so prices need no companion font.
 *
 * Only the Latin files are fetched before anything else. The browser fetches the Bengali files as soon
 * as a page shows Bengali letters; until then the text stands in the device's own Bengali font, set to
 * the same width in globals.css.
 *
 * The Anek files are cut from the original by scripts/brand/cut-anek.py (D-240). They keep every
 * Bengali glyph and joining rule; ₹ is in the Latin file, so an English price needs no Bengali file.
 */
export const tiro = Tiro_Bangla({
  weight: "400",
  style: "normal",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-tiro",
});

// The options have to be written out in each call: the build reads them without running the file.
export const anek = localFont({
  src: "../fonts/anek-bangla-latin-400-500.woff2",
  weight: "400 500",
  display: "swap",
  variable: "--font-anek",
  declarations: [{ prop: "font-family", value: "anek" }],
});
const anekLatin600 = localFont({
  src: "../fonts/anek-bangla-latin-600.woff2",
  weight: "600",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "font-family", value: "anek" }],
});
const anekBengali = localFont({
  src: "../fonts/anek-bangla-bengali-400-500.woff2",
  weight: "400 500",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "anek" },
    { prop: "unicode-range", value: "U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0-1CF7, U+200C-200D, U+25CC, U+A8F1, U+11DF0-11DF1" },
  ],
});
const anekBengali600 = localFont({
  src: "../fonts/anek-bangla-bengali-600.woff2",
  weight: "600",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "anek" },
    { prop: "unicode-range", value: "U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0-1CF7, U+200C-200D, U+25CC, U+A8F1, U+11DF0-11DF1" },
  ],
});
/** Naming them keeps their files in the build; they share the family name of `anek`. */
export const anekFiles = [anek, anekLatin600, anekBengali, anekBengali600];

/** Class names that define the font variables on <html>. */
export const fontVariables = `${tiro.variable} ${anek.variable}`;
