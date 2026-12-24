import type { Types } from "mongoose";
import type { Role } from "@/core/permissions";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { User } from "./model";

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
