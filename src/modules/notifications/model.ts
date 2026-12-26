import { Schema, type InferSchemaType } from "mongoose";
import { type AppendOnlyBaseFields, type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { NOTIFICATION_TYPES } from "@/core/notifications";
import { defineModel } from "@/lib/db/model";

/**
 * emailLog (D-065): one row per email. It never holds a sign-in code or the message body.
 * "sent" means the mail server accepted it, never that it was delivered (§0.4). "logged" means no mail
 * account is set up, so it was only written to the server log and nobody received it.
 */
const emailLogSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, immutable: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    isDemo: { type: Boolean, default: false },
    to: { type: String, required: true },
    type: { type: String, required: true, maxlength: 60 },
    locale: { type: String, enum: ["en", "bn"], required: true },
    subject: { type: String, required: true, maxlength: 300 },
    status: { type: String, enum: ["queued", "sent", "logged", "failed"], required: true, default: "queued" },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: null, maxlength: 500 },
    providerMessageId: { type: String, default: null },
    /** Only for notification emails: enough to write the message again when it is resent. */
    toName: { type: String, default: null },
    params: { type: Schema.Types.Mixed, default: null },
    link: { type: String, default: null },
    sentAt: { type: Date, default: null },
  },
  { collection: "emailLog", timestamps: true, strict: "throw", versionKey: false },
);
emailLogSchema.index({ businessId: 1, status: 1, createdAt: -1 });
emailLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

export type EmailLogDoc = InferSchemaType<typeof emailLogSchema> & AppendOnlyBaseFields;
export const EmailLog = defineModel<EmailLogDoc>("EmailLog", emailLogSchema);

/** notifications (§17.2): the text is made from `type` and `params` in the reader's language. */
const notificationSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, immutable: true },
    isDemo: { type: Boolean, default: false },
    recipientUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    params: { type: Schema.Types.Mixed, default: {} },
    link: { type: String, default: null },
    readAt: { type: Date, default: null },
  },
  { collection: "notifications", timestamps: true, strict: "throw", versionKey: false, minimize: false },
);
notificationSchema.index({ recipientUserId: 1, createdAt: -1 });
notificationSchema.index({ recipientUserId: 1, readAt: 1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

export type NotificationDoc = InferSchemaType<typeof notificationSchema> & AppendOnlyBaseFields;
export const Notification = defineModel<NotificationDoc>("Notification", notificationSchema);

/** reminderKeys (§17.4): one row for each reminder that was sent, so the daily job can run twice. */
const reminderKeySchema = new Schema(
  {
    key: { type: String, required: true, maxlength: 200 },
    sentAt: { type: Date, required: true },
  },
  { collection: "reminderKeys", strict: "throw", versionKey: false },
);
reminderKeySchema.index({ key: 1 }, { unique: true });
reminderKeySchema.index({ sentAt: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 });
export const ReminderKey = defineModel("ReminderKey", reminderKeySchema);

/** notificationTemplates: the owner's choices. An empty text means the standard wording is used. */
const templateSchema = new Schema(
  {
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    inApp: { type: Boolean, required: true },
    email: { type: Boolean, required: true },
    title: { ...l10nField() },
    body: { ...l10nField() },
  },
  { collection: "notificationTemplates" },
);
templateSchema.plugin(basePlugin);
templateSchema.index({ businessId: 1, type: 1 }, { unique: true });

export type NotificationTemplateDoc = InferSchemaType<typeof templateSchema> & BaseFields;
export const NotificationTemplate = defineModel<NotificationTemplateDoc>("NotificationTemplate", templateSchema);
