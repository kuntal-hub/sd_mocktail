import type { Illustration } from "./event-types";

export const THEME_ILLUSTRATION_KEYS = ["bengali-traditional", "royal", "floral", "minimal", "modern", "rustic"] as const;
export type ThemeIllustrationKey = (typeof THEME_ILLUSTRATION_KEYS)[number];

/** Theme illustrations (§14.8). The caller labels them "Inspiration": they show an idea, not work done. */
export const THEME_ILLUSTRATIONS: Record<ThemeIllustrationKey, Illustration> = {
  // A brass lamp between two banana plants.
  "bengali-traditional": {
    ink: [
      "M80 100V58M64 106H96M70 100H90M60 58Q80 72 100 58Z",
      "M24 106V60M24 60Q8 46 10 24Q26 34 24 60Q26 32 42 22Q46 46 24 60",
      "M136 106V60M136 60Q152 46 150 24Q134 34 136 60Q134 32 118 22Q114 46 136 60",
      "M74 80H86",
    ].join(""),
    accent: ["M80 54q-9 -14 0 -28q9 14 0 28Z", "M10 14Q80 2 150 14", "M30 11l0 0M50 9l0 0M70 8l0 0M90 8l0 0M110 9l0 0M130 11l0 0"].join(""),
  },
  // Three arches of an old mansion with a chandelier.
  royal: {
    ink: [
      "M52 106V52Q52 26 80 14Q108 26 108 52V106",
      "M16 106V64Q16 48 30 40Q44 48 44 64V106",
      "M116 106V64Q116 48 130 40Q144 48 144 64V106",
      "M8 106H152",
    ].join(""),
    accent: ["M80 14V44M64 52Q80 66 96 52M80 44L64 52M80 44L96 52", "M64 48l0 0M80 60l0 0M96 48l0 0M72 58l0 0M88 58l0 0", "M30 40V54M130 40V54"].join(""),
  },
  // A full vase of flowers.
  floral: {
    ink: [
      "M60 74H100L94 106H66Z",
      "M80 74V46M72 74Q66 60 52 56M88 74Q94 60 108 56M76 74Q70 50 62 36M84 74Q90 50 98 36",
      "M52 56a9 9 0 1 0 -18 -2a9 9 0 1 0 18 2ZM108 56a9 9 0 1 1 18 -2a9 9 0 1 1 -18 2Z",
      "M71 37a9 9 0 1 0 -18 0a9 9 0 1 0 18 0ZM107 37a9 9 0 1 0 -18 0a9 9 0 1 0 18 0Z",
    ].join(""),
    accent: [
      "M80 46Q66 36 70 20Q76 22 80 14Q84 22 90 20Q94 36 80 46Z",
      "M43 55l0 0M117 55l0 0M62 37l0 0M98 37l0 0",
      "M66 86H94",
    ].join(""),
  },
  // One table, one branch, much space.
  minimal: {
    ink: ["M34 78H126M44 78V106M116 78V106", "M86 78V60H98V78", "M92 60Q94 38 110 24"].join(""),
    accent: ["M98 44q10 -2 12 -10q-10 0 -12 10ZM94 52q-10 0 -13 -9q10 0 13 9ZM104 32q-6 -6 -3 -13q7 5 3 13Z"].join(""),
  },
  // A truss stage with crossing beams.
  modern: {
    ink: ["M20 22H140V32H20Z", "M20 32V106M140 32V106", "M20 32l10 -10l10 10l10 -10l10 10l10 -10l10 10l10 -10l10 10l10 -10l10 10l10 -10l10 10", "M36 94H124V106H36Z"].join(""),
    accent: ["M44 32L30 94M44 32L78 94", "M116 32L130 94M116 32L82 94", "M80 32V52M70 62a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z", "M70 62H90M80 52V72"].join(""),
  },
  // A lantern on a bamboo frame beside a clay pot.
  rustic: {
    ink: [
      "M22 14V106M22 24H96M22 44L44 24",
      "M22 54l3 0M22 80l3 0",
      "M72 40H92L98 52V76L92 84H72L66 76V52Z",
      "M112 78Q100 104 124 106Q148 104 136 78M110 78H138M114 78V70H134V78",
    ].join(""),
    accent: ["M82 24V40", "M82 74q-8 -8 0 -20q8 12 0 20Z", "M112 90L118 96L124 90L130 96L136 90", "M118 70Q116 54 106 48M124 70V46M130 70Q132 54 142 48"].join(""),
  },
};
