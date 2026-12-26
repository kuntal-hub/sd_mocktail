import { Schema, type InferSchemaType } from "mongoose";
import { FOOD_WISHES, MAX_INVITED } from "@/core/guests";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * eventGuests (§14.6): one row for each guest or family. The status is worked out from what really
 * happened (core/guests.ts). The private address is made from `linkNonce` and a secret of the server,
 * so the host can copy it again while the database holds only its hash.
 */
const guestSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "EventPlan", required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    nameLower: { type: String, required: true },
    phone: { type: String, default: "" },
    group: { type: String, default: "", trim: true },
    /** people invited behind this name; null when the host has not said */
    invited: { type: Number, default: null, min: 1, max: MAX_INVITED },
    linkNonce: { type: String, required: true },
    tokenHash: { type: String, required: true },
    sharedAt: { type: Date, default: null },
    openedAt: { type: Date, default: null },
    reply: {
      type: new Schema(
        {
          attending: { type: Boolean, required: true },
          count: { type: Number, required: true, min: 0 },
          food: { type: String, enum: FOOD_WISHES, required: true },
          message: { type: String, default: "" },
          at: { type: Date, required: true },
          /** `host`: written down by the family, for guests who answered by phone */
          by: { type: String, enum: ["guest", "host"], required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    /** answered through the address on the invitation, so the host did not write this name */
    fromInvitation: { type: Boolean, default: false },
    checkedInCount: { type: Number, default: null, min: 0 },
    checkedInAt: { type: Date, default: null },
  },
  { collection: "eventGuests" },
);
guestSchema.plugin(basePlugin);
guestSchema.index({ eventId: 1, archivedAt: 1, group: 1, nameLower: 1 });
guestSchema.index({ tokenHash: 1 }, { unique: true });

export type EventGuestDoc = InferSchemaType<typeof guestSchema> & BaseFields;
export const EventGuest = defineModel<EventGuestDoc>("EventGuest", guestSchema);