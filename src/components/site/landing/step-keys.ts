/** The five steps of a booking (LP-10), in their order. */
export const STEP_KEYS = ["plan", "customise", "quotation", "advance", "celebrate"] as const;
export type StepKey = (typeof STEP_KEYS)[number];
