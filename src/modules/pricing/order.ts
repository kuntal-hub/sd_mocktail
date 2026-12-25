import type { Types } from "mongoose";
import { z } from "zod";
import { objectIdString } from "@/core/validation";

/** "One place up" or "one place down" in a list the owner orders. */
export const moveInput = z.object({ id: objectIdString, direction: z.enum(["up", "down"]) });
export type MoveInput = z.output<typeof moveInput>;

/**
 * The writes that move one row among its siblings (given in their present order). All numbers are
 * written anew, so rows that once shared a number cannot get stuck.
 */
export function orderWrites(siblings: { _id: Types.ObjectId }[], { id, direction }: MoveInput) {
  const ids = siblings.map((r) => r._id);
  const from = ids.findIndex((i) => i.toHexString() === id);
  const to = from + (direction === "up" ? -1 : 1);
  if (from >= 0 && to >= 0 && to < ids.length) [ids[from], ids[to]] = [ids[to]!, ids[from]!];
  return ids.map((_id, order) => ({ updateOne: { filter: { _id }, update: { $set: { order } } } }));
}
