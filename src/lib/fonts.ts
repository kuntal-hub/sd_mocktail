import { Anek_Bangla, Tiro_Bangla } from "next/font/google";

/**
 * Self-hosted fonts (DESIGN-SYSTEM §3.1, TYPE-01/02). Both families cover Bengali and Latin.
 * - Tiro Bangla: display (headlines, section titles, wordmark). Regular only for now; the italic is
 *   added when a public component uses it (D-083).
 * - Anek Bangla: interface and body, variable weight. Its `tnum` feature gives true tabular digits
 *   (checked with HarfBuzz, D-083), so prices need no companion font.
 *
 * `subsets` only says what every page fetches before anything else. The Bengali files (210 KB) are part
 * of both families all the same: the browser fetches them as soon as a page shows Bengali letters, so
 * an English page on a phone does not wait for them (3.13).
 */
export const tiro = Tiro_Bangla({
  weight: "400",
  style: "normal",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-tiro",
});

export const anek = Anek_Bangla({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-anek",
});

/** Class names that define the font variables on <html>. */
export const fontVariables = `${tiro.variable} ${anek.variable}`;
