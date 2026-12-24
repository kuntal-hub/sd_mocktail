import { createHash } from "node:crypto";
import type { Types } from "mongoose";
import type { Role } from "@/core/permissions";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { describeDevice } from "./device";
import { PendingRegistration, Session, User } from "./model";

export interface AuthUser {
  id: Types.ObjectId;
  name: string;
  email: string;
  role: Role;
  locale: "en" | "bn";
  blockedAt: Date | null;
}

export async function findAuthUserByEmail(ctx: BusinessContext, email: string): Promise<AuthUser | null> {
  await connectDb();
  const u = await User.findOne(
    { email: email.trim().toLowerCase(), businessId: ctx.businessId },
    { name: 1, email: 1, role: 1, locale: 1, blockedAt: 1 },
  ).lean();
  if (!u) return null;
  return {
    id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    locale: u.locale ?? "en",
    blockedAt: u.blockedAt ?? null,
  };
}

export async function ownerExists(ctx: BusinessContext): Promise<boolean> {
  await connectDb();
  return (await User.exists({ businessId: ctx.businessId, role: "owner" })) !== null;
}

/** Names by user id, for lists only the owner sees. */
export async function findPeople(ctx: BusinessContext, ids: Types.ObjectId[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  await connectDb();
  const rows = await User.find({ _id: { $in: ids }, businessId: ctx.businessId }, { name: 1 }).lean();
  return new Map(rows.map((r) => [r._id.toHexString(), r.name]));
}

export interface DeviceSession {
  id: string;
  device: string;
  signedInAt: Date;
  current: boolean;
}

/** The devices a person is signed in on: this one first, then the newest. */
export async function listSessions(userId: Types.ObjectId, currentId: string): Promise<DeviceSession[]> {
  await connectDb();
  const rows = await Session.find(
    { userId, expiresAt: { $gt: new Date() } },
    { userAgent: 1, createdAt: 1 },
  )
    .sort({ createdAt: -1 })
    .lean();
  return rows
    .map((r) => ({
      id: r._id.toHexString(),
      device: describeDevice(r.userAgent),
      signedInAt: r.createdAt,
      current: r._id.toHexString() === currentId,
    }))
    .sort((a, b) => Number(b.current) - Number(a.current));
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** The address to show on the "enter the code" page, or null when there is nothing waiting. */
export async function findPendingRegistration(
  token: string,
): Promise<{ email: string; role: "customer" | "vendor" } | null> {
  await connectDb();
  const row = await PendingRegistration.findOne(
    { tokenHash: hashToken(token), expiresAt: { $gt: new Date() } },
    { email: 1, role: 1 },
  ).lean();
  return row ? { email: row.email, role: row.role } : null;
}

export interface Recipient {
  id: Types.ObjectId;
  name: string;
  email: string;
  role: Role;
  locale: "en" | "bn";
}

async function recipient(filter: Record<string, unknown>): Promise<Recipient | null> {
  await connectDb();
  const u = await User.findOne(filter, { name: 1, email: 1, role: 1, locale: 1 }).lean();
  return u ? { id: u._id, name: u.name, email: u.email, role: u.role, locale: u.locale ?? "en" } : null;
}

export const findRecipient = (ctx: BusinessContext, userId: Types.ObjectId) =>
  recipient({ _id: userId, businessId: ctx.businessId, blockedAt: null });

export const findOwnerRecipient = (ctx: BusinessContext) => recipient({ businessId: ctx.businessId, role: "owner" });
