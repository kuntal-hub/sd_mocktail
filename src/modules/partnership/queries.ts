import type { Types } from "mongoose";
import { limits } from "@/config/limits";
import type { LocalDate } from "@/core/dates";
import { type LedgerDirection, type PartnerEntryType, type PartnerTotals, partnerTotals } from "@/core/finance";
import type { Bp, Paise } from "@/core/money";
import type { PaymentMethod } from "@/core/payment-methods";
import { localPhone, objectIdString } from "@/core/validation";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Partner, type PartnerLedgerDoc, PartnerLedgerEntry, PartnerShareAgreement } from "./model";

/** Owner only, all of it (§16.4). Nothing here may be sent to a customer, vendor or visitor. */

export interface PartnerListItem {
  id: string;
  name: string;
  active: boolean;
  joinedOn: LocalDate;
  totals: PartnerTotals;
}

export async function listPartners(ctx: BusinessContext): Promise<PartnerListItem[]> {
  await connectDb();
  const [partners, entries] = await Promise.all([
    scoped(Partner, ctx).find().sort({ active: -1, name: 1, _id: 1 }),
    scoped(PartnerLedgerEntry, ctx).find({ status: "active" }),
  ]);
  return partners.map((p) => ({
    id: p._id.toHexString(),
    name: p.name,
    active: p.active,
    joinedOn: p.joinedOn,
    totals: partnerTotals(entries.filter((e) => e.partnerId.equals(p._id))),
  }));
}

export interface PartnerOption {
  id: string;
  name: string;
}

/** For choosing a partner in a form. */
export async function activePartners(ctx: BusinessContext): Promise<PartnerOption[]> {
  await connectDb();
  const rows = await scoped(Partner, ctx).find({ active: true }).sort({ name: 1, _id: 1 });
  return rows.map((p) => ({ id: p._id.toHexString(), name: p.name }));
}

export async function partnerNames(ctx: BusinessContext, ids: Types.ObjectId[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  await connectDb();
  const rows = await scoped(Partner, ctx, { includeArchived: true }).find({ _id: { $in: ids } });
  return new Map(rows.map((p) => [p._id.toHexString(), p.name]));
}

export interface PartnerRecord extends PartnerListItem {
  phone: string;
  email: string;
  notes: string;
  version: number;
}

export async function getPartner(ctx: BusinessContext, id: string): Promise<PartnerRecord | null> {
  if (!objectIdString.safeParse(id).success) return null;
  await connectDb();
  const row = await scoped(Partner, ctx).findById(id);
  if (!row) return null;
  const entries = await scoped(PartnerLedgerEntry, ctx).find({ partnerId: row._id, status: "active" });
  return {
    id: row._id.toHexString(),
    name: row.name,
    active: row.active,
    joinedOn: row.joinedOn,
    totals: partnerTotals(entries),
    phone: localPhone(row.phone ?? ""),
    email: row.email ?? "",
    notes: row.notes ?? "",
    version: row.version,
  };
}

export interface LedgerItem {
  id: string;
  type: PartnerEntryType;
  direction: LedgerDirection;
  amountPaise: Paise;
  date: LocalDate;
  method: PaymentMethod | null;
  ref: string | null;
  notes: string | null;
  /** The expense this belongs to, for a link. */
  expenseId: string | null;
  status: "active" | "void";
  voidReason: string | null;
}

/** The whole history, void entries included (PTR-02, PAY-08). */
export async function listLedger(
  ctx: BusinessContext,
  partnerId: string,
  page: number,
): Promise<{ items: LedgerItem[]; totalPages: number }> {
  if (!objectIdString.safeParse(partnerId).success) return { items: [], totalPages: 1 };
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const ledger = scoped(PartnerLedgerEntry, ctx);
  const [rows, total] = await Promise.all([
    ledger.find({ partnerId }).sort({ date: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    ledger.countDocuments({ partnerId }),
  ]);
  return { items: rows.map(toItem), totalPages: Math.max(1, Math.ceil(total / size)) };
}

function toItem(row: PartnerLedgerDoc): LedgerItem {
  return {
    id: row._id.toHexString(),
    type: row.type,
    direction: row.direction,
    amountPaise: row.amountPaise,
    date: row.date,
    method: row.method ?? null,
    ref: row.ref ?? null,
    notes: row.notes ?? null,
    expenseId: row.expenseId?.toHexString() ?? null,
    status: row.status,
    voidReason: row.voidReason ?? null,
  };
}

/** Every entry of every partner, oldest first, for the export. */
export async function allLedgerEntries(ctx: BusinessContext): Promise<(LedgerItem & { partner: string })[]> {
  await connectDb();
  const rows = await scoped(PartnerLedgerEntry, ctx).find().sort({ date: 1, _id: 1 });
  const names = await partnerNames(ctx, rows.map((r) => r.partnerId));
  return rows.map((r) => ({ ...toItem(r), partner: names.get(r.partnerId.toHexString()) ?? "" }));
}

export interface AgreementItem {
  id: string;
  effectiveFrom: LocalDate;
  shares: { partnerId: string; name: string; percentBp: Bp }[];
  note: string | null;
  status: "active" | "void";
  voidReason: string | null;
}

/** Newest first, void ones included. */
export async function listAgreements(ctx: BusinessContext): Promise<AgreementItem[]> {
  await connectDb();
  const rows = await scoped(PartnerShareAgreement, ctx).find().sort({ effectiveFrom: -1, _id: -1 });
  const names = await partnerNames(ctx, rows.flatMap((r) => r.shares.map((s) => s.partnerId)));
  return rows.map((r) => ({
    id: r._id.toHexString(),
    effectiveFrom: r.effectiveFrom,
    shares: r.shares.map((s) => ({
      partnerId: s.partnerId.toHexString(),
      name: names.get(s.partnerId.toHexString()) ?? "",
      percentBp: s.percentBp,
    })),
    note: r.note ?? null,
    status: r.status,
    voidReason: r.voidReason ?? null,
  }));
}
