/** Rules of customer reviews (§18.2). No database here. */

export const RATINGS = [1, 2, 3, 4, 5] as const;

/** A review with so few stars is hidden only with a reason that is written down (REV-02). */
export const LOW_RATING = 2;
export const hidingNeedsReason = (overall: number | null): boolean => overall !== null && overall <= LOW_RATING;

/** An average is shown only from this many approved customer reviews (REV-04). */
export const AVERAGE_FROM = 3;
export const MAX_REVIEW_PHOTOS = 4;

export interface Average {
  value: number;
  count: number;
}

/** Null when nobody has rated. Whether it may be shown is a question of `count`, see `publicAverage`. */
export function averageOf(ratings: readonly number[]): Average | null {
  if (ratings.length === 0) return null;
  return { value: Math.round((ratings.reduce((n, r) => n + r, 0) / ratings.length) * 10) / 10, count: ratings.length };
}

export function publicAverage(ratings: readonly number[]): Average | null {
  return ratings.length >= AVERAGE_FROM ? averageOf(ratings) : null;
}
