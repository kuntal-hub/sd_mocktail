/**
 * Where the words of a 3D scene stand: beside it when this matches, above and below it otherwise. The
 * same rule as the `side` variant in globals.css, so the camera and the words never disagree.
 */
export const SIDE = "(min-aspect-ratio: 1/1) and (min-width: 35rem)";
export const isSide = () => window.matchMedia(SIDE).matches;

/** The part of a frame that the words leave free, from its top: 0 to 1. */
export type Room = readonly [top: number, bottom: number];

/** How the words of "The days we help with" stand: its 3D street follows them. */
export interface DaysWords {
  /** beside the arch, or above and below it */
  side: boolean;
  /** what they leave free when they stand above and below */
  room: Room;
  /** the width of one stop as a part of the window */
  stride: number;
}

/** The end of an element above and the start of one below, as parts of `height`. Transforms do not count. */
export function roomBetween(above: HTMLElement | null, below: readonly HTMLElement[] | number, height: number): Room {
  const top = above ? above.offsetTop + above.offsetHeight : 0;
  const bottom = typeof below === "number" ? height - below : Math.min(height, ...below.map((el) => el.offsetTop));
  return [Math.max(0, top / height), Math.min(1, bottom / height)];
}