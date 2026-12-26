import { z } from "zod";
import { FOOD_WISHES, MAX_GUEST_ROWS, MAX_INVITED, MAX_PARTY } from "@/core/guests";
import { emptyableText, objectIdString, optionalPhoneIN, requiredText, version, wholeNumber } from "@/core/validation";

const people = z.union([z.literal("").transform(() => null), wholeNumber(1, MAX_INVITED)]);

/** One guest or family, as the form sends it. */
export const guestForm = z.object({
  eventId: objectIdString,
  id: z.union([z.literal(""), objectIdString]),
  version,
  name: requiredText(120),
  phone: optionalPhoneIN,
  group: emptyableText(60),
  invited: people,
});
export type GuestFormValues = z.input<typeof guestForm>;
export type GuestInput = z.output<typeof guestForm>;

/** Guests read from a pasted list or a file; checked again here. */
export const guestImport = z.object({
  eventId: objectIdString,
  guests: z
    .array(z.object({ name: requiredText(120), phone: optionalPhoneIN, group: emptyableText(60), invited: z.number().int().min(1).max(MAX_INVITED).nullable() }))
    .min(1, "validation.required")
    .max(MAX_GUEST_ROWS, "validation.tooLarge"),
});

export const guestRef = z.object({ eventId: objectIdString, id: objectIdString });

/** An answer: from the guest's own page, or written down by the family after a phone call. */
export const replyForm = z
  .object({
    attending: z.enum(["yes", "no"], "validation.chooseOne"),
    count: z.string().trim(),
    food: z.enum(FOOD_WISHES),
    message: emptyableText(500),
  })
  .transform((v, ctx) => {
    if (v.attending === "no") return { attending: false, count: 0, food: "any" as const, message: v.message };
    const count = /^\d{1,3}$/.test(v.count) ? Number(v.count) : 0;
    if (count < 1) {
      ctx.addIssue({ code: "custom", path: ["count"], message: v.count === "" ? "validation.required" : "validation.zero" });
      return z.NEVER;
    }
    return { attending: true, count, food: v.food, message: v.message };
  });
export type ReplyFormValues = z.input<typeof replyForm>;
export type ReplyInput = z.output<typeof replyForm>;

/** Somebody who came through the address on an invitation says who they are first. */
export const openReplyName = requiredText(120);
export const checkInCount = z.number().int().min(0).max(MAX_INVITED).nullable();
export { MAX_PARTY };