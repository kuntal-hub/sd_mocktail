/**
 * Design tokens shared by code that cannot read CSS (canvas, generated images, GSAP, tests).
 * `src/app/globals.css` holds the same values for Tailwind; tests/design/tokens.test.ts keeps them equal.
 * Source: docs/DESIGN-SYSTEM.md §2, §3.4, §5.1.
 */
export const colors = {
  forest: "#123D32",
  emerald: "#174B3B",
  gold: "#D6B36A",
  goldInk: "#7A5C1E",
  ivory: "#FAF8F2",
  ivoryDeep: "#F1EDE2",
  white: "#FFFFFF",
  charcoal: "#22282A",
  charcoalMuted: "#5B6366",
  lineStrong: "#7B8784",
  success: "#2F6E3B",
  successBg: "#E6F2E8",
  warning: "#8A5A00",
  warningBg: "#FBF1DC",
  danger: "#A3312A",
  dangerBg: "#F8E5E3",
  info: "#1F5A80",
  infoBg: "#E4EEF5",
} as const;

export type ColorToken = keyof typeof colors;

/** Text/background pairs the design uses, with the minimum contrast each must meet (WCAG 2.2 AA). */
export const textPairs: { text: ColorToken; on: ColorToken; min: number; use: string }[] = [
  { text: "forest", on: "ivory", min: 4.5, use: "headings and links on ivory" },
  { text: "charcoal", on: "ivory", min: 4.5, use: "body text" },
  { text: "charcoal", on: "white", min: 4.5, use: "body text on panels" },
  { text: "charcoalMuted", on: "ivory", min: 4.5, use: "help text" },
  { text: "charcoalMuted", on: "white", min: 4.5, use: "help text on panels" },
  { text: "charcoalMuted", on: "ivoryDeep", min: 4.5, use: "help text in striped rows" },
  { text: "goldInk", on: "ivory", min: 4.5, use: "gold-toned text on light" },
  { text: "goldInk", on: "white", min: 4.5, use: "gold-toned text on panels" },
  { text: "ivory", on: "forest", min: 4.5, use: "body text on dark" },
  { text: "gold", on: "forest", min: 4.5, use: "headings and accents on dark" },
  { text: "gold", on: "emerald", min: 4.5, use: "text on raised dark surfaces" },
  { text: "ivory", on: "emerald", min: 4.5, use: "body text on raised dark surfaces" },
  { text: "forest", on: "gold", min: 4.5, use: "primary button on dark" },
  { text: "ivory", on: "forest", min: 4.5, use: "primary button on light" },
  { text: "success", on: "ivory", min: 4.5, use: "success text" },
  { text: "success", on: "successBg", min: 4.5, use: "success pill" },
  { text: "warning", on: "ivory", min: 4.5, use: "warning text" },
  { text: "warning", on: "white", min: 4.5, use: "warning text on panels" },
  { text: "warning", on: "warningBg", min: 4.5, use: "warning pill" },
  { text: "danger", on: "ivory", min: 4.5, use: "error text" },
  { text: "danger", on: "white", min: 4.5, use: "error text on panels" },
  { text: "danger", on: "dangerBg", min: 4.5, use: "danger pill" },
  { text: "info", on: "ivory", min: 4.5, use: "information text" },
  { text: "info", on: "infoBg", min: 4.5, use: "info pill, Price on Request tag" },
];

/** Non-text pairs (focus rings, meaningful icons, input borders) need 3:1 (WCAG 1.4.11). */
export const uiPairs: { fg: ColorToken; on: ColorToken; min: number; use: string }[] = [
  { fg: "forest", on: "ivory", min: 3, use: "focus ring on light" },
  { fg: "gold", on: "forest", min: 3, use: "focus ring on dark" },
  { fg: "lineStrong", on: "white", min: 3, use: "input border" },
  { fg: "lineStrong", on: "ivory", min: 3, use: "input border on ivory" },
];

/** `gold` on light surfaces, which must never carry meaning (DESIGN-SYSTEM §2.1). */
export const forbiddenOnLight: { text: ColorToken; on: ColorToken }[] = [
  { text: "gold", on: "ivory" },
  { text: "gold", on: "white" },
];

export const radius = { crisp: 4, panel: 16, pill: 999 } as const;

/** Motion tokens in seconds, for GSAP (DESIGN-SYSTEM §5.1). */
export const motion = {
  fast: 0.12,
  base: 0.18,
  panel: 0.24,
  page: 0.22,
  stagger: 0.06,
  /** cubic-bezier control points for CSS and GSAP CustomEase-free curves */
  easeOut: [0.22, 1, 0.36, 1] as const,
  easePour: [0.65, 0, 0.35, 1] as const,
} as const;
