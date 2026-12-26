/**
 * Who may do what with a shared event (§14.11). The person who made the event is its host; everyone
 * else has one of three permissions, and each one includes the ones before it.
 * Sending, accepting a quotation, cancelling and inviting people stay with the host.
 */
export const FAMILY_PERMISSIONS = ["view", "comment", "edit"] as const;
export type FamilyPermission = (typeof FAMILY_PERMISSIONS)[number];
export type EventLevel = FamilyPermission | "host";

const RANK: Readonly<Record<EventLevel, number>> = { view: 1, comment: 2, edit: 3, host: 4 };

export const allows = (has: EventLevel, needs: EventLevel): boolean => RANK[has] >= RANK[needs];

/** People who can be invited to one event at the same time. */
export const MAX_FAMILY = 20;
