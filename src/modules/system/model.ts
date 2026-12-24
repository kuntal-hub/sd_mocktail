import { Schema, type InferSchemaType } from "mongoose";
import { type AppendOnlyBaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/** counters (§4.4, D-016): key = `<businessId>:<kind>:<year>`. Incremented atomically, never reused. */
const counterSchema = new Schema(
  {
    key: { type: String, required: true },
    seq: { type: Number, required: true, default: 0, min: 0 },
  },
  { collection: "counters", timestamps: true, strict: "throw" },
);
counterSchema.index({ key: 1 }, { unique: true });

export type CounterDoc = InferSchemaType<typeof counterSchema>;
export const Counter = defineModel<CounterDoc>("Counter", counterSchema);

/** idempotencyKeys (IMP-15): the first result of a submission is returned for repeats. TTL 48 h. */
const idempotencySchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true },
    scope: { type: String, required: true, maxlength: 60 },
    key: { type: String, required: true, maxlength: 100 },
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    status: { type: String, enum: ["pending", "done"], required: true, default: "pending" },
    resultRef: { type: String, default: null },
  },
  { collection: "idempotencyKeys", timestamps: true, strict: "throw" },
);
idempotencySchema.index({ businessId: 1, scope: 1, key: 1 }, { unique: true });
idempotencySchema.index({ createdAt: 1 }, { expireAfterSeconds: 48 * 60 * 60 });

export type IdempotencyKeyDoc = InferSchemaType<typeof idempotencySchema>;
export const IdempotencyKey = defineModel<IdempotencyKeyDoc>("IdempotencyKey", idempotencySchema);

/**
 * rateLimits (SEC-04, D-066): fixed window per key. The key holds a keyed hash of the email or IP
 * address, never the value itself. The TTL index only cleans up; the window is checked in the update.
 */
const rateLimitSchema = new Schema(
  {
    key: { type: String, required: true, maxlength: 120 },
    count: { type: Number, required: true, min: 0 },
    windowStart: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "rateLimits", versionKey: false, strict: "throw" },
);
rateLimitSchema.index({ key: 1 }, { unique: true });
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitDoc = InferSchemaType<typeof rateLimitSchema>;
export const RateLimit = defineModel<RateLimitDoc>("RateLimit", rateLimitSchema);

/** auditLogs (SEC-09): append-only; changed fields only, secrets redacted. */
export const AUDIT_CATEGORIES = [
  "auth",
  "pricing",
  "status",
  "payment",
  "refund",
  "void",
  "approval",
  "block",
  "export",
  "settings",
  "content",
] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];
export const AUDIT_ACTOR_ROLES = ["customer", "vendor", "owner", "system"] as const;
export type AuditActorRole = (typeof AUDIT_ACTOR_ROLES)[number];

const auditSchema = new Schema(
  {
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    actorRole: { type: String, enum: AUDIT_ACTOR_ROLES, required: true },
    category: { type: String, enum: AUDIT_CATEGORIES, required: true },
    action: { type: String, required: true, maxlength: 100 },
    entity: { type: String, required: true, maxlength: 60 },
    entityId: { type: String, default: null, maxlength: 100 },
    changes: {
      type: [{ _id: false, field: String, from: Schema.Types.Mixed, to: Schema.Types.Mixed }],
      default: [],
    },
    ipHash: { type: String, default: null },
    userAgent: { type: String, default: null, maxlength: 200 },
    at: { type: Date, required: true, default: () => new Date() },
  },
  { collection: "auditLogs" },
);
auditSchema.plugin(basePlugin, { appendOnly: true });
auditSchema.index({ businessId: 1, at: -1 });
auditSchema.index({ businessId: 1, entity: 1, entityId: 1, at: -1 });
auditSchema.index({ businessId: 1, category: 1, at: -1 });
// Sign-in history is kept for a year; other audit entries are kept.
auditSchema.index(
  { at: 1 },
  { expireAfterSeconds: 365 * 24 * 60 * 60, partialFilterExpression: { category: "auth" } },
);

export type AuditLogDoc = InferSchemaType<typeof auditSchema> & AppendOnlyBaseFields;
export const AuditLog = defineModel<AuditLogDoc>("AuditLog", auditSchema);
