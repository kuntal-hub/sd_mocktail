import { Schema, type InferSchemaType } from "mongoose";
import { FAMILY_PERMISSIONS } from "@/core/family";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { ACTIVITY_KINDS, COMMENT_KINDS, MEMBER_STATUSES, SUGGESTION_STATUSES } from "./constants";

/** familyCollaborators (§14.11): one row for each person invited to one event. Only a hash of the address is kept. */
const memberSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "EventPlan", required: true, immutable: true },
    inviteEmail: { type: String, required: true, lowercase: true, trim: true },
    /** the login that accepted; null while the invitation is open */
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    /** shown to the others in this event; from the account that accepted */
    name: { type: String, default: "" },
    permission: { type: String, enum: FAMILY_PERMISSIONS, required: true },
    status: { type: String, enum: MEMBER_STATUSES, required: true, default: "invited" },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
    removedAt: { type: Date, default: null },
  },
  { collection: "familyCollaborators" },
);
memberSchema.plugin(basePlugin);
memberSchema.index({ eventId: 1, inviteEmail: 1 }, { unique: true });
memberSchema.index({ tokenHash: 1 }, { unique: true });
memberSchema.index({ businessId: 1, userId: 1, status: 1 });
export type FamilyMemberDoc = InferSchemaType<typeof memberSchema> & BaseFields;
export const FamilyMember = defineModel<FamilyMemberDoc>("FamilyMember", memberSchema);

/** eventComments (§14.11): remarks, and dishes that somebody would like on the menu. */
const commentSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "EventPlan", required: true, immutable: true },
    authorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    authorName: { type: String, required: true },
    kind: { type: String, enum: COMMENT_KINDS, required: true, immutable: true },
    body: { type: String, default: "" },
    /** for a menu suggestion */
    menuItemId: { type: Schema.Types.ObjectId, ref: "MenuItem", default: null },
    suggestionStatus: { type: String, enum: [...SUGGESTION_STATUSES, null], default: null },
  },
  { collection: "eventComments" },
);
commentSchema.plugin(basePlugin);
commentSchema.index({ eventId: 1, createdAt: -1 });
export type EventCommentDoc = InferSchemaType<typeof commentSchema> & BaseFields;
export const EventComment = defineModel<EventCommentDoc>("EventComment", commentSchema);

/** eventActivityLogs (§14.11): what happened in a shared event, in words made when it is read. */
const activitySchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, immutable: true },
    eventId: { type: Schema.Types.ObjectId, ref: "EventPlan", required: true, immutable: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    actorName: { type: String, required: true },
    kind: { type: String, enum: ACTIVITY_KINDS, required: true, immutable: true },
    /** a name or a number the sentence needs */
    about: { type: String, default: "" },
    at: { type: Date, required: true, immutable: true },
  },
  { collection: "eventActivityLogs", strict: "throw" },
);
activitySchema.index({ eventId: 1, at: -1 });
export type EventActivityDoc = InferSchemaType<typeof activitySchema>;
export const EventActivity = defineModel<EventActivityDoc>("EventActivity", activitySchema);
