/**
 * Event-type illustrations, first set (DESIGN-SYSTEM §4.3, AST-10). Original single-weight line
 * drawings in a 160 × 120 box: `ink` lines in the surface's text colour, `accent` lines in gold.
 * Shown only where no real photo exists yet, and labelled "Illustration" by the caller.
 */
export interface Illustration {
  ink: string;
  accent: string;
}

export const EVENT_TYPE_KEYS = ["wedding", "reception", "birthday", "engagement", "annaprashan", "corporate"] as const;
export type EventTypeKey = (typeof EVENT_TYPE_KEYS)[number];

export const EVENT_TYPE_ILLUSTRATIONS: Record<EventTypeKey, Illustration> = {
  // The groom's shola topor beside the bride's mukut, joined by a garland.
  wedding: {
    ink: [
      "M38 98L56 22L74 98",
      "M42.5 80H69.5M46.5 62H65.5M50.5 44H61.5",
      "M36 98H76",
      "M92 98V72Q92 58 106 52Q120 46 134 52Q148 58 148 72V98",
      "M92 98H148",
      "M96 66L104 54L110 64L120 48L130 64L136 54L144 66",
    ].join(""),
    accent: [
      "M56 22L56 14",
      "M56 50l0 0M56 70l0 0M56 88l0 0",
      "M120 48l0 -6",
      "M40 104Q72 122 92 104",
      "M50 110l0 0M62 113l0 0M74 113l0 0M84 110l0 0",
      "M98 84H142",
      "M104 90l0 0M114 90l0 0M126 90l0 0M136 90l0 0",
    ].join(""),
  },
  // Bou bhat: a banana leaf with a plate of rice and three small bowls.
  reception: {
    ink: [
      "M14 86C40 52 116 40 148 56C126 92 50 104 14 86Z",
      "M18 84C56 70 104 60 146 57",
      "M40 79L52 66M62 74L74 60M86 70L98 56M108 66L120 54",
      "M64 82a18 9 0 1 0 36 0a18 9 0 1 0 -36 0Z",
    ].join(""),
    accent: [
      "M72 80q10 -10 20 0",
      "M112 66a7 3.5 0 1 0 14 0a7 3.5 0 1 0 -14 0Z",
      "M44 88a7 3.5 0 1 0 14 0a7 3.5 0 1 0 -14 0Z",
      "M108 84a7 3.5 0 1 0 14 0a7 3.5 0 1 0 -14 0Z",
    ].join(""),
  },
  // A two-tier cake with three candles and a line of bunting.
  birthday: {
    ink: [
      "M44 102V78H116V102",
      "M36 102H124",
      "M56 78V60H104V78",
      "M44 86Q52 92 60 86Q68 92 76 86Q84 92 92 86Q100 92 108 86Q112 90 116 86",
      "M66 60V48M80 60V44M94 60V48",
    ].join(""),
    accent: [
      "M66 48q-3 -5 0 -9q3 4 0 9Z",
      "M80 44q-3 -5 0 -9q3 4 0 9Z",
      "M94 48q-3 -5 0 -9q3 4 0 9Z",
      "M10 18Q80 36 150 18",
      "M24 22l5 10l5 -8M56 27l5 10l5 -9M94 27l5 10l5 -10M126 22l5 9l5 -10",
    ].join(""),
  },
  // Ashirbad: a brass plate with paddy and durba grass, and a ring.
  engagement: {
    ink: [
      "M28 92a52 14 0 1 0 104 0a52 14 0 1 0 -104 0Z",
      "M40 92a40 8 0 1 0 80 0a40 8 0 1 0 -80 0Z",
      "M64 90C62 74 58 64 52 56M72 89C72 72 70 60 68 50M84 89C86 72 90 62 96 54M92 90C96 78 102 70 108 66",
      "M118 44a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z",
    ].join(""),
    accent: [
      "M127 35l-4 -6h8z",
      "M54 60l0 0M60 66l0 0M70 56l0 0M88 60l0 0M100 64l0 0M78 82l0 0M66 84l0 0M94 84l0 0",
    ].join(""),
  },
  // Annaprashan: a small bowl with a mound of rice and a spoon.
  annaprashan: {
    ink: [
      "M40 70H120Q118 100 80 102Q42 100 40 70Z",
      "M62 102L58 110H102L98 102",
      "M112 66L137.65 35.94",
      "M139.28 26.65A5 8 42 1 0 146.72 33.35A5 8 42 1 0 139.28 26.65Z",
    ].join(""),
    accent: [
      "M46 70Q50 54 64 52Q72 42 84 46Q98 42 104 54Q116 56 114 70",
      "M64 60l0 0M76 54l0 0M88 52l0 0M98 60l0 0M70 66l0 0M86 64l0 0",
    ].join(""),
  },
  // A lectern with a microphone in front of a stage backdrop.
  corporate: {
    ink: [
      "M18 20H142V72H18Z",
      "M58 112L64 70H96L102 112Z",
      "M54 112H106",
      "M62 70H98",
      "M86 70V56L96 46",
    ].join(""),
    accent: [
      "M93 44a4 5 -40 1 0 7 -5a4 5 -40 1 0 -7 5Z",
      "M30 34H82M30 46H66",
      "M118 30l0 0M128 30l0 0M118 40l0 0M128 40l0 0",
    ].join(""),
  },
};
