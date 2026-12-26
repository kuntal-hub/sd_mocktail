import { z } from "zod";
import { FAMILY_PERMISSIONS } from "@/core/family";
import { isLocalTime } from "@/core/dates";
import { SHARE_TOKEN } from "@/core/share";
import { email, emptyableText, localDate, objectIdString, requiredText } from "@/core/validation";

export const inviteForm = z.object({ eventId: objectIdString, email, permission: z.enum(FAMILY_PERMISSIONS, "validation.chooseOne") });

/** By the address in the message, or from the list of invitations in the account. */
export const inviteRef = z.union([z.object({ token: z.string().regex(SHARE_TOKEN) }), z.object({ id: objectIdString })]);

export const memberRef = z.object({ eventId: objectIdString, id: objectIdString });
export const permissionForm = memberRef.extend({ permission: z.enum(FAMILY_PERMISSIONS) });

export const commentForm = z.object({ eventId: objectIdString, body: requiredText(1000) });
export const suggestionForm = z.object({ eventId: objectIdString, menuItemId: z.string().min(1, "validation.chooseOne").pipe(objectIdString), body: emptyableText(300) });
export const suggestionAnswer = memberRef.extend({ accept: z.boolean() });
export const sharedMenu = z.object({ eventId: objectIdString, menuId: objectIdString, shared: z.boolean() });

const time = z.string().refine((v) => v === "" || isLocalTime(v), "validation.time");
/** What a family member who may edit can change in a plan that was not sent yet. No money is in it. */
export const detailsForm = z
  .object({
    eventId: objectIdString,
    name: emptyableText(100),
    eventDate: z.union([z.literal(""), localDate]),
    startTime: time,
    endTime: time,
    venue: emptyableText(150),
    place: emptyableText(200),
    /** "" = not given yet */
    guests: z
      .string()
      .trim()
      .regex(/^\d{0,5}$/, "validation.wholeNumber")
      .transform((v) => Number(v || 0)),
    notes: emptyableText(2000),
  })
  .superRefine((v, ctx) => {
    if ((v.startTime === "") !== (v.endTime === "")) ctx.addIssue({ code: "custom", path: [v.startTime === "" ? "startTime" : "endTime"], message: "validation.required" });
  });
export type DetailsFormValues = z.input<typeof detailsForm>;
export type DetailsInput = z.output<typeof detailsForm>;