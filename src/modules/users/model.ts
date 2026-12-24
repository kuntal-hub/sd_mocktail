import { Schema, type InferSchemaType, type Types } from "mongoose";
import { ROLES } from "@/core/permissions";
import { SERVICE_KEYS } from "@/core/service-types";
import { defineModel } from "@/lib/db/model";

/**
 * Mongoose views of the collections Better Auth reads (DATA-MODEL §1). Better Auth owns sign-in,
 * sessions and codes; our service creates people, so a user, their password and their profile are
 * saved in one transaction (D-092). `strict: false` leaves fields Better Auth adds untouched.
 */
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, required: true, default: false },
    image: { type: String, default: null },
    role: { type: String, enum: ROLES, required: true },
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true },
    phone: { type: String, default: null },
    phoneVerified: { type: Boolean, default: false },
    locale: { type: String, enum: ["en", "bn"], default: "en" },
    blockedAt: { type: Date, default: null },
    blockedReason: { type: String, default: null },
    consentAt: { type: Date, default: null },
    consentVersion: { type: String, default: null },
    deletionRequestedAt: { type: Date, default: null },
    anonymizedAt: { type: Date, default: null },
    twoFactorEnabled: { type: Boolean, default: false },
  },
  { collection: "users", timestamps: true, strict: false, versionKey: false },
);
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ businessId: 1, role: 1, createdAt: -1 });
// SEC-10: the database itself refuses a second owner.
userSchema.index(
  { businessId: 1 },
  { name: "one_owner_per_business", unique: true, partialFilterExpression: { role: "owner" } },
);
export type UserDoc = InferSchemaType<typeof userSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const User = defineModel<UserDoc>("User", userSchema);

const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    token: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
  },
  { collection: "sessions", timestamps: true, strict: false, versionKey: false },
);
sessionSchema.index({ token: 1 }, { unique: true });
sessionSchema.index({ userId: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export type SessionDoc = InferSchemaType<typeof sessionSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const Session = defineModel<SessionDoc>("Session", sessionSchema);

const accountSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    /** Better Auth compares this with the user id as text. */
    accountId: { type: String, required: true },
    providerId: { type: String, required: true },
    password: { type: String, default: null },
  },
  { collection: "accounts", timestamps: true, strict: false, versionKey: false },
);
accountSchema.index({ userId: 1 });
export type AccountDoc = InferSchemaType<typeof accountSchema> & { _id: Types.ObjectId };
export const Account = defineModel<AccountDoc>("Account", accountSchema);

/**
 * pendingRegistrations (D-092): what someone typed at sign-up, kept until they prove the email with
 * a code, then deleted. No account exists before that, so nobody can register another person's
 * address first. The browser holds a random token; only its hash is stored. Deleted after an hour.
 */
const pendingSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true },
    tokenHash: { type: String, required: true },
    role: { type: String, enum: ["customer", "vendor"], required: true },
    email: { type: String, required: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    locale: { type: String, enum: ["en", "bn"], required: true },
    passwordHash: { type: String, required: true },
    consentAt: { type: Date, required: true },
    consentVersion: { type: String, required: true },
    vendor: {
      type: new Schema(
        {
          businessName: { type: String, required: true },
          serviceKeys: { type: [{ type: String, enum: SERVICE_KEYS }], required: true },
          areaNotes: { type: String, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    /** null when the email already has an account: no code can ever match (SEC-05). */
    codeHash: { type: String, default: null },
    codeExpiresAt: { type: Date, required: true },
    attempts: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { collection: "pendingRegistrations", timestamps: true, strict: "throw", versionKey: false },
);
pendingSchema.index({ tokenHash: 1 }, { unique: true });
pendingSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export type PendingRegistrationDoc = InferSchemaType<typeof pendingSchema> & { _id: Types.ObjectId };
export const PendingRegistration = defineModel<PendingRegistrationDoc>(
  "PendingRegistration",
  pendingSchema,
);
