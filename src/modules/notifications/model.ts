import { Schema, type InferSchemaType } from "mongoose";
import { type AppendOnlyBaseFields } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * emailLog (D-065): one row per email. It never holds a sign-in code or the message body.
 * "sent" means the mail server accepted it, never that it was delivered (§0.4).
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
    status: { type: String, enum: ["queued", "sent", "failed"], required: true, default: "queued" },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: null, maxlength: 500 },
    providerMessageId: { type: String, default: null },
    sentAt: { type: Date, default: null },
  },
  { collection: "emailLog", timestamps: true, strict: "throw", versionKey: false },
);
emailLogSchema.index({ businessId: 1, status: 1, createdAt: -1 });
emailLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

export type EmailLogDoc = InferSchemaType<typeof emailLogSchema> & AppendOnlyBaseFields;
export const EmailLog = defineModel<EmailLogDoc>("EmailLog", emailLogSchema);
