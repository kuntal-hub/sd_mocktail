import "server-only";
import { Types } from "mongoose";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { AppError, notFound } from "@/core/errors";
import { isRole, type Role } from "@/core/permissions";
import type { VendorStatus } from "@/core/service-types";
import type { BusinessContext } from "@/lib/db/scoped";
import { getBusinessContext } from "@/modules/business/queries";
import { findCustomerIdByUser } from "@/modules/customers/queries";
import { findVendorAccessByUser } from "@/modules/vendors/queries";
import { getAuth } from "./server";

/**
 * Who is asking, checked on the server for every page, action and route (SEC-01). `proxy.ts` and
 * hidden buttons are conveniences, never the protection.
 * - no session (or a blocked user): UNAUTHENTICATED;
 * - the wrong role: NOT_FOUND, the same as a record that does not exist (SEC-02).
 */
export interface Actor extends BusinessContext {
  userId: Types.ObjectId;
  sessionId: string;
  role: Role;
  name: string;
  email: string;
  locale: "en" | "bn";
}
export type OwnerActor = Actor & { role: "owner"; twoFactorEnabled: boolean };
export type CustomerActor = Actor & { role: "customer"; customerId: Types.ObjectId };
export type VendorActor = Actor & {
  role: "vendor";
  vendorId: Types.ObjectId;
  vendorStatus: VendorStatus;
  statusReason: string | null;
};

type SessionActor = Actor & { twoFactorEnabled: boolean };

/**
 * Reads the session once per request. The cookies are the current ones: an action that renews the
 * session (new password, two-step sign-in) redraws its page in the same request, whose own Cookie
 * header still names the old, deleted session.
 */
export const getActor = cache(async (): Promise<SessionActor | null> => {
  const requestHeaders = new Headers(await headers());
  requestHeaders.set("cookie", (await cookies()).toString());
  const auth = await getAuth();
  const found = await auth.api.getSession({ headers: requestHeaders });
  if (!found) return null;
  const { user, session } = found;
  if (user.blockedAt || !isRole(user.role)) return null;
  const ctx = await getBusinessContext();
  return {
    businessId: ctx.businessId,
    userId: new Types.ObjectId(user.id),
    sessionId: session.id,
    role: user.role,
    name: user.name,
    email: user.email,
    locale: user.locale === "bn" ? "bn" : "en",
    twoFactorEnabled: user.twoFactorEnabled === true,
  };
});

export async function requireUser(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) throw new AppError("UNAUTHENTICATED");
  return actor;
}

export async function requireOwner(): Promise<OwnerActor> {
  const actor = await getActor();
  if (!actor) throw new AppError("UNAUTHENTICATED");
  if (actor.role !== "owner") throw notFound();
  return { ...actor, role: "owner" };
}

export async function requireCustomer(): Promise<CustomerActor> {
  const actor = await requireUser();
  if (actor.role !== "customer") throw notFound();
  const customerId = await findCustomerIdByUser(actor, actor.userId);
  if (!customerId) throw notFound();
  return { ...actor, role: "customer", customerId };
}

/** Pending, rejected and suspended vendors pass only with `{ anyStatus: true }` (ACC-02). */
export async function requireVendor(options: { anyStatus?: boolean } = {}): Promise<VendorActor> {
  const actor = await requireUser();
  if (actor.role !== "vendor") throw notFound();
  const vendor = await findVendorAccessByUser(actor, actor.userId);
  if (!vendor) throw notFound();
  if (vendor.status !== "approved" && !options.anyStatus) throw notFound();
  return {
    ...actor,
    role: "vendor",
    vendorId: vendor.id,
    vendorStatus: vendor.status,
    statusReason: vendor.statusReason,
  };
}
