import localFont from "next/font/local";

/**
 * Self-hosted fonts (DESIGN-SYSTEM §3.1, TYPE-01/02). Both families cover Bengali and Latin.
 * - Tiro Bangla: display (headlines, section titles, wordmark). Regular only for now; the italic is
 *   added when a public component uses it (D-083).
 * - Anek Bangla: interface and body, in the weights the design uses: 400 to 500 in one file, and 600
 *   (prices) in a file of its own that only pages with a price fetch. Its `tnum` feature gives true
 *   tabular digits (checked with HarfBuzz, D-083), so prices need no companion font.
 *
 * Only basic Latin (letters, digits, usual signs, ₹) is fetched before anything else: both languages need
 * it. The browser fetches the other files as soon as a page shows one of their letters. Until then Bengali
 * stands in the device's own font, set to the same width in globals.css.
 *
 * The files are cut from the originals by scripts/brand/cut-fonts.py (D-240, D-247). They keep every
 * Bengali glyph and joining rule. The files of one family share its name; where two cover a letter, the
 * later one is used, so the basic files need no range.
 */

// The options have to be written out in each call: the build reads them without running the file.
export const tiro = localFont({
  src: "../fonts/tiro-bangla-basic.woff2",
  weight: "400",
  display: "swap",
  variable: "--font-tiro",
  adjustFontFallback: "Times New Roman",
  declarations: [{ prop: "font-family", value: "tiro" }],
});
const tiroLatin = localFont({
  src: "../fonts/tiro-bangla-latin.woff2",
  weight: "400",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "tiro" },
    { prop: "unicode-range", value: "U+00A1-00A8, U+00AA-00B6, U+00B8-00D6, U+00D8-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1EFF, U+2000-200B, U+2010-2012, U+2015-2017, U+201A-201B, U+201E-2021, U+2023-2025, U+2027-206F, U+20A0-20B8, U+20BA-20C4, U+2113, U+2122, U+2191, U+2193, U+2215, U+2C60-2C7F, U+A720-A7FF, U+FEFF, U+FFFD" },
  ],
});
const tiroBengali = localFont({
  src: "../fonts/tiro-bangla-bengali.woff2",
  weight: "400",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "tiro" },
    { prop: "unicode-range", value: "U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0-1CF7, U+200C-200D, U+25CC, U+A8F1, U+11DF0-11DF1" },
  ],
});

export const anek = localFont({
  src: "../fonts/anek-bangla-basic-400-500.woff2",
  weight: "400 500",
  display: "swap",
  variable: "--font-anek",
  adjustFontFallback: "Arial",
  declarations: [{ prop: "font-family", value: "anek" }],
});
const anekLatin = localFont({
  src: "../fonts/anek-bangla-latin-400-500.woff2",
  weight: "400 500",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "anek" },
    { prop: "unicode-range", value: "U+00A1-00A8, U+00AA-00B6, U+00B8-00D6, U+00D8-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1EFF, U+2000-200B, U+2010-2012, U+2015-2017, U+201A-201B, U+201E-2021, U+2023-2025, U+2027-206F, U+20A0-20B8, U+20BA-20C4, U+2113, U+2122, U+2191, U+2193, U+2215, U+2C60-2C7F, U+A720-A7FF, U+FEFF, U+FFFD" },
  ],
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
const anekBasic600 = localFont({
  src: "../fonts/anek-bangla-basic-600.woff2",
  weight: "600",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "font-family", value: "anek" }],
});
const anekLatin600 = localFont({
  src: "../fonts/anek-bangla-latin-600.woff2",
  weight: "600",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "anek" },
    { prop: "unicode-range", value: "U+00A1-00A8, U+00AA-00B6, U+00B8-00D6, U+00D8-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1EFF, U+2000-200B, U+2010-2012, U+2015-2017, U+201A-201B, U+201E-2021, U+2023-2025, U+2027-206F, U+20A0-20B8, U+20BA-20C4, U+2113, U+2122, U+2191, U+2193, U+2215, U+2C60-2C7F, U+A720-A7FF, U+FEFF, U+FFFD" },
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

/** Naming them keeps their files in the build; they share the family names of `tiro` and `anek`. */
export const fontFiles = [tiro, tiroLatin, tiroBengali, anek, anekLatin, anekBengali, anekBasic600, anekLatin600, anekBengali600];

/** Class names that define the font variables on <html>. */
export const fontVariables = `${tiro.variable} ${anek.variable}`;
