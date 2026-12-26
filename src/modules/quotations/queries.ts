import { Types } from "mongoose";
import { limits } from "@/config/limits";
import { addDays, formatDate, toLocalDate } from "@/core/dates";
import {
  type CateringType,
  compareQuotationLines,
  isDerivedLine,
  isPackagePart,
  COMPONENT_KEYS,
  type ComponentKey,
  type LineChange,
  type RuleType,
  type SelectedSlot,
} from "@/core/pricing";
import { objectIdString } from "@/core/validation";
import type { BookingStatus } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { personSearch } from "@/lib/db/person-search";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { escapeRegExp } from "@/lib/sanitize";
import { Booking, type BookingDoc, ChangeRequest } from "@/modules/bookings/model";
import { customerNames, listCases } from "@/modules/bookings/queries";
import type { Text2 } from "@/modules/catalog/dto";
import { listCategoryOptions } from "@/modules/catalog/admin-queries";
import { Service, ServiceCategory } from "@/modules/catalog/model";
import { Customer } from "@/modules/customers/model";
import { type DishOption, listDishOptions } from "@/modules/food/admin-queries";
import { MenuTemplate } from "@/modules/menus/model";
import { toSelectedSlots } from "@/modules/menus/selection";
import { getPricingConfig } from "@/modules/pricing/queries";
import { listShareLinks } from "@/modules/shares/queries";
import { calculate, type Calculation, type OwnerLine, ownerLines } from "./calculate";
import { type QuotationDocument, type RevisionKind, type RevisionStatus, statusToday, waitsForAnswer } from "./document";
import { QuotationRevision, type QuotationRevisionDoc } from "./model";
import { listPackageChoices, type PackageChoice } from "./packages";
import { quoteInput, type QuoteInput } from "./schema";

const validId = (id: string) => /^[a-f0-9]{24}$/i.test(id);

// --- Owner only: these hold costs and the owner's notes ---

/** So many days before its last one, a quotation counts as ending soon. */
const ENDING_DAYS = 2;
const endingSoon = (today: string) => ({ status: "sent" as const, validUntil: { $gte: today, $lte: addDays(today, ENDING_DAYS) } });

/** For the dashboard: sent quotations that end today or in the next two days. */
export async function countExpiringQuotations(owner: BusinessContext): Promise<number> {
  await connectDb();
  return scoped(QuotationRevision, owner).countDocuments(endingSoon(toLocalDate()));
}

export const QUOTATION_VIEWS = ["sent", "expiring", "draft", "answered", "expired", "all"] as const;
export type QuotationView = (typeof QUOTATION_VIEWS)[number];

export interface RevisionRow {
  id: string;
  number: string;
  revisionNo: number;
  bookingId: string;
  customer: string;
  kind: RevisionKind;
  status: RevisionStatus;
  totalPaise: number | null;
  validUntil: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  createdAt: string;
  answer: { text: string; toldToOwner: boolean; at: string } | null;
}

const toRow = (r: QuotationRevisionDoc, customer: string, today: string): RevisionRow => ({
  id: r._id.toHexString(),
  number: r.displayNumber,
  revisionNo: r.revisionNo,
  bookingId: r.bookingId.toHexString(),
  customer,
  kind: r.kind,
  status: statusToday(r, today),
  totalPaise: r.totalPaise,
  validUntil: r.validUntil,
  sentAt: r.sentAt?.toISOString() ?? null,
  viewedAt: r.viewedAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
  answer: r.response && r.respondedAt ? { text: r.response.text, toldToOwner: r.response.toldToOwner, at: r.respondedAt.toISOString() } : null,
});

export async function listQuotations(
  owner: BusinessContext,
  { q, view, page, size = limits.pagination.defaultPageSize }: { q: string; view: QuotationView; page: number; size?: number },
): Promise<{ items: RevisionRow[]; totalPages: number }> {
  await connectDb();
  const today = toLocalDate();
  const where: Record<string, unknown> = {
    draft: { status: "draft" },
    // Expired is worked out from the day, so a missed daily job never shows a wrong list (WF-04).
    sent: { status: "sent", validUntil: { $gte: today } },
    expiring: endingSoon(today),
    answered: { status: { $in: ["accepted", "rejected", "changes_requested"] } },
    expired: { $or: [{ status: "expired" }, { status: "sent", validUntil: { $lt: today } }] },
    all: { status: { $ne: "discarded" } },
  }[view];
  const text = q.trim();
  if (text) {
    const people = await scoped(Customer, owner).find(personSearch(text, "nameLower")).limit(200);
    where.$and = [{ $or: [{ displayNumber: new RegExp(`(^|-)${escapeRegExp(text.toUpperCase())}`) }, { customerId: { $in: people.map((p) => p._id) } }] }];
  }
  const revisions = scoped(QuotationRevision, owner);
  const [rows, total] = await Promise.all([
    revisions.find(where).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    revisions.countDocuments(where),
  ]);
  const names = await customerNames(owner, rows.map((r) => r.customerId));
  return {
    items: rows.map((r) => toRow(r as QuotationRevisionDoc, names.get(r.customerId.toHexString()) ?? "", today)),
    totalPages: Math.max(1, Math.ceil(total / size)),
  };
}

/** Bookings without an agreed price: a quotation can be started for them, or copied to them. */
export async function listQuotableCases(owner: BusinessContext): Promise<{ id: string; label: string; detail: string }[]> {
  const { items } = await listCases(owner, { q: "", view: "open", page: 1, size: 200 });
  return items.map((b) => ({ id: b.id, label: `${b.customer}, ${b.event}`, detail: [b.number, b.eventDate ? formatDate(b.eventDate, "en") : ""].filter(Boolean).join(", ") }));
}

/** Every revision of one booking's quotation, newest first (QT-01 "history"). */
export async function listRevisions(owner: BusinessContext, bookingId: string): Promise<RevisionRow[]> {
  await connectDb();
  const rows = await scoped(QuotationRevision, owner).find({ bookingId: new Types.ObjectId(bookingId) }).sort({ revisionNo: -1 });
  return rows.map((r) => toRow(r as QuotationRevisionDoc, "", toLocalDate()));
}

export interface Preview {
  lines: OwnerLine[];
  totals: { grossPaise: number; discountPaise: number; taxPaise: number; totalPaise: number } | null;
  advancePaise: number;
  knownCostPaise: number;
  costsComplete: boolean;
  margin: { marginPaise: number; marginBp: number | null } | null;
  itemCount: number | null;
  issues: Calculation["price"]["issues"];
  hints: Calculation["price"]["hints"];
  missing: string[];
  ready: boolean;
}

async function toPreview(calc: Calculation): Promise<Preview> {
  const { price } = calc;
  return {
    lines: await ownerLines(calc),
    totals: price.totals,
    advancePaise: calc.advancePaise,
    knownCostPaise: calc.knownCostPaise,
    costsComplete: calc.costsComplete,
    margin: calc.margin,
    itemCount: price.catering?.itemCount ?? null,
    issues: price.issues,
    hints: price.hints,
    missing: price.missing,
    ready: price.ready,
  };
}

/** What the owner's choices cost and leave, with today's rates. Nothing is saved. */
export async function previewQuotation(owner: BusinessContext, revisionId: string, input: QuoteInput): Promise<Preview | null> {
  await connectDb();
  const row = await scoped(QuotationRevision, owner).findById(revisionId);
  const booking = row && ((await scoped(Booking, owner).findById(row.bookingId)) as BookingDoc | null);
  return booking ? toPreview(await calculate(owner, booking, input)) : null;
}

const FOOD_GROUPS: ReadonlySet<string> = new Set(["food", "serving", "catering"]);

export interface Selling {
  /** a service that has no price yet is left out */
  paise: Record<string, number>;
  /** services inside the price of a package: they have no price of their own */
  inPackage: string[];
}

/**
 * Owner only: what the customer pays (or is offered) for each service, from the newest quotation of
 * the booking, before discount and tax. Used beside a vendor's price; nothing is stored, so it is
 * right whenever the quotation changes (QT-04).
 */
export async function sellingByService(owner: BusinessContext, bookingId: string): Promise<Selling> {
  await connectDb();
  const revision = (await scoped(QuotationRevision, owner)
    .findOne({ bookingId: new Types.ObjectId(bookingId), status: { $in: ["draft", "sent", "accepted"] } })
    .sort({ revisionNo: -1 })) as QuotationRevisionDoc | null;
  if (!revision) return { paise: {}, inPackage: [] };
  let lines: { id: string; food: boolean; transport: boolean; paise: number | null }[];
  if (revision.document) {
    lines = revision.document.lines.filter((l) => l.group !== "package").map((l) => ({ id: l.id, food: FOOD_GROUPS.has(l.group), transport: l.group === "transport", paise: l.amountPaise }));
  } else {
    const booking = await scoped(Booking, owner).findById(bookingId);
    if (!booking) return { paise: {}, inPackage: [] };
    const { price } = await calculate(owner, booking as BookingDoc, revision.input);
    lines = price.lines
      .filter((l) => !isDerivedLine(l) && !isPackagePart(l))
      .map((l) => ({
        id: l.id,
        food: (["food", "premium", "counter", "serving", "component"].includes(l.kind) || l.component !== null) && l.component !== "transport",
        transport: l.kind === "transport" || l.component === "transport",
        paise: l.amountPaise,
      }));
  }
  const { packageId, services: chosen, components } = revision.input;
  const own = new Set(lines.map((l) => l.id.split(":")[1] ?? ""));
  const inside = packageId ? chosen.map((s) => s.serviceId).filter((id) => !own.has(id)) : [];
  const ids = [...own, ...inside].filter((id) => objectIdString.safeParse(id).success);
  const services = await scoped(Service, owner, { includeArchived: true }).find({ _id: { $in: ids } });
  const categories = await scoped(ServiceCategory, owner, { includeArchived: true }).find({ _id: { $in: services.map((s) => s.categoryId) } });
  const slug = new Map(categories.map((c) => [c._id.toHexString(), c.slug]));
  const byId = new Map(services.map((s) => [s._id.toHexString(), slug.get(s.categoryId.toHexString())]));
  const result = new Map<string, number | null>();
  for (const line of lines) {
    const key = line.food ? "catering" : line.transport ? "transport" : byId.get(line.id.split(":")[1] ?? "");
    if (!key) continue;
    const before = result.has(key) ? result.get(key)! : 0;
    result.set(key, before === null || line.paise === null ? null : before + line.paise);
  }
  // Part of these prices is in the package, so what is left over would only be half the story.
  const inPackage = !packageId
    ? []
    : ["catering", ...inside.flatMap((id) => byId.get(id) ?? []), ...(components.some((c) => c.key === "transport") && !lines.some((l) => l.transport) ? ["transport"] : [])];
  return {
    paise: Object.fromEntries([...result].filter((entry): entry is [string, number] => entry[1] !== null && !inPackage.includes(entry[0]))),
    inPackage,
  };
}

export interface QuotationRecord extends RevisionRow {
  version: number;
  locale: "en" | "bn";
  booking: { id: string; number: string; status: BookingStatus; event: string; eventDate: string | null; place: string };
  customerRegistered: boolean;
  /** a draft: what the customer wants different, in their words */
  asked: string | null;
  input: QuoteInput;
  /** draft: calculated now; sent: null, because everything is in `document` */
  preview: Preview | null;
  document: QuotationDocument | null;
  sentCosts: { lines: { id: string; label: string; amountPaise: number; costPaise: number | null; own: boolean; note: string | null }[]; knownPaise: number; complete: boolean } | null;
}

export async function getQuotation(owner: BusinessContext, id: string): Promise<QuotationRecord | null> {
  if (!validId(id)) return null;
  await connectDb();
  const row = (await scoped(QuotationRevision, owner, { includeArchived: true }).findById(id)) as QuotationRevisionDoc | null;
  if (!row) return null;
  const booking = (await scoped(Booking, owner).findById(row.bookingId)) as BookingDoc | null;
  if (!booking) return null;
  const customer = await scoped(Customer, owner, { includeArchived: true }).findById(row.customerId);
  // Older drafts get the fields that were added since, so the builder always has a whole form.
  const input = quoteInput.safeParse(row.input).data ?? row.input;
  const asked = row.status === "draft" ? await whatTheyAsked(owner, row) : null;
  const cost = new Map(row.costs.map((c) => [c.id, c.paise]));
  const charged = row.document?.lines.filter((l) => !["discount", "tax", "rounding"].includes(l.group)) ?? [];
  return {
    ...toRow(row, customer?.name ?? "", toLocalDate()),
    version: row.version,
    locale: row.locale,
    booking: {
      id: booking._id.toHexString(),
      number: booking.bookingNumber ?? booking.enquiryNumber,
      status: booking.status,
      event: booking.eventName?.en || "Event",
      eventDate: booking.eventDate ?? null,
      place: booking.place,
    },
    customerRegistered: Boolean(customer?.userId),
    asked,
    input,
    preview: row.status === "draft" ? await toPreview(await calculate(owner, booking, input)) : null,
    document: row.document,
    sentCosts: row.document
      ? {
          lines: charged.map((l) => {
            const own = row.input.overrides.find((o) => o.lineId === l.id);
            return {
              id: l.id,
              label: l.label.en,
              amountPaise: l.amountPaise,
              costPaise: cost.get(l.id) ?? null,
              own: Boolean(own),
              note: own?.note ?? row.input.lines.find((x) => `owner:${x.id}` === l.id)?.note ?? null,
            };
          }),
          knownPaise: row.costs.reduce((n, c) => n + (c.paise ?? 0), 0),
          complete: row.costs.length > 0 && row.costs.every((c) => c.paise !== null),
        }
      : null,
  };
}

/** The wish a draft answers: a change request, or what they wrote about the revision before it. */
async function whatTheyAsked(owner: BusinessContext, draft: QuotationRevisionDoc): Promise<string | null> {
  if (draft.changeRequestId) {
    const wish = await scoped(ChangeRequest, owner).findOne({ _id: draft.changeRequestId });
    return wish ? `${wish.note}${wish.guests ? ` (${wish.guests} guests)` : ""}` : null;
  }
  const [before] = (await scoped(QuotationRevision, owner)
    .find({ quotationId: draft.quotationId, revisionNo: { $lt: draft.revisionNo }, status: { $nin: ["draft", "discarded"] } })
    .sort({ revisionNo: -1 })
    .limit(1)) as QuotationRevisionDoc[];
  return before?.response && before.response.action !== "accept" ? before.response.text || null : null;
}

/** Everything the builder offers to choose from. */
export interface QuoteChoices {
  packages: PackageChoice[];
  dishes: DishOption[];
  menus: { id: string; name: string; slots: SelectedSlot[] }[];
  cateringTypes: { type: CateringType; optional: ComponentKey[] }[];
  services: { id: string; name: string; category: string; rules: { id: string; name: string; type: RuleType }[] }[];
  zones: { id: string; name: string }[];
}

export async function findQuoteChoices(owner: BusinessContext, packageId = ""): Promise<QuoteChoices> {
  await connectDb();
  const [config, dishes, menus, services, categories, packages] = await Promise.all([
    getPricingConfig(owner),
    listDishOptions(owner),
    scoped(MenuTemplate, owner).find({ status: "active" }).sort({ featured: -1, "name.en": 1 }),
    scoped(Service, owner).find({ status: "active" }).sort({ order: 1, _id: 1 }),
    listCategoryOptions(owner),
    listPackageChoices(owner, packageId),
  ]);
  const category = new Map(categories.map((c: { id: string; name: string }) => [c.id, c.name]));
  return {
    packages,
    dishes,
    menus: menus.map((m) => ({
      id: m._id.toHexString(),
      name: m.name.en,
      slots: toSelectedSlots(m.sections).flatMap((s) => (s.dishIds.length > 0 ? [{ ...s, dishIds: [...s.dishIds] }] : [])),
    })),
    cateringTypes: Object.entries(config.catering.types).flatMap(([type, t]) =>
      t.enabled ? [{ type: type as CateringType, optional: COMPONENT_KEYS.filter((key) => key !== "transport" && t.components[key].mode === "optional") }] : [],
    ),
    services: services.map((s) => ({
      id: s._id.toHexString(),
      name: s.name?.en ?? "",
      category: category.get(s.categoryId.toHexString()) ?? "",
      rules: (config.services[s._id.toHexString()]?.rules ?? []).map((r) => ({ id: r.id, name: r.name.en || (r.isDefault ? "Main price" : "Other price"), type: r.type })),
    })),
    zones: Object.values(config.zones).map((z) => ({ id: z.id, name: z.name.en })),
  };
}

// --- For the customer, the print page and shared links. Fields are listed by hand (SEC-03, QT-04). ---

export interface CustomerQuotation {
  id: string;
  number: string;
  revisionNo: number;
  kind: RevisionKind;
  status: Exclude<RevisionStatus, "draft" | "discarded">;
  sentAt: string;
  validUntil: string;
  locale: "en" | "bn";
  document: QuotationDocument;
}

export function toCustomerQuotation(r: QuotationRevisionDoc): CustomerQuotation | null {
  const status = statusToday(r, toLocalDate());
  if (!r.document || !r.sentAt || !r.validUntil || status === "draft" || status === "discarded") return null;
  return {
    id: r._id.toHexString(),
    number: r.displayNumber,
    revisionNo: r.revisionNo,
    kind: r.kind,
    status,
    sentAt: r.sentAt.toISOString(),
    validUntil: r.validUntil,
    locale: r.locale,
    document: r.document,
  };
}

type Me = BusinessContext & { customerId: Types.ObjectId };

export interface QuotationForAnswer {
  quotation: CustomerQuotation;
  /** the revision before it, to show what is different */
  previousNumber: string | null;
  changes: { id: string; label: Text2; change: Exclude<LineChange, "same">; beforePaise: number | null; afterPaise: number | null }[];
  totalBeforePaise: number | null;
  dishesAdded: Text2[];
  dishesRemoved: Text2[];
  guestsBefore: number | null;
  /** all revisions that were sent, newest first */
  history: { id: string; number: string; status: CustomerQuotation["status"]; sentAt: string; totalPaise: number }[];
  /** the customer can answer this one now */
  canAnswer: boolean;
  /** they asked for a new one after this one ran out, and it has not come yet */
  renewalAsked: boolean;
}

/** One sent revision for its print page or behind a private link; the caller has checked who may read it. */
export async function getSentQuotation(ctx: BusinessContext & { customerId?: Types.ObjectId }, id: Types.ObjectId): Promise<CustomerQuotation | null> {
  await connectDb();
  const row = await scoped(QuotationRevision, ctx).findOne({ _id: id, ...(ctx.customerId ? { customerId: ctx.customerId } : {}) });
  return row ? toCustomerQuotation(row as QuotationRevisionDoc) : null;
}

/** The private links this person made for one quotation. */
export async function listMyQuotationLinks(me: BusinessContext & { userId: Types.ObjectId }, revisionId: string) {
  return listShareLinks(me, "quotation", new Types.ObjectId(revisionId), me.userId);
}

const sentRevisions = (me: Me, bookingId: Types.ObjectId) =>
  scoped(QuotationRevision, me)
    .find({ bookingId, customerId: me.customerId, status: { $nin: ["draft", "discarded"] } })
    .sort({ revisionNo: -1 });

/** One revision (or the newest) of the customer's own booking; null for anyone else's (SEC-02). */
export async function getMyQuotation(me: Me, bookingId: string, revisionId?: string): Promise<QuotationForAnswer | null> {
  if (!validId(bookingId) || (revisionId !== undefined && !validId(revisionId))) return null;
  await connectDb();
  const rows = (await sentRevisions(me, new Types.ObjectId(bookingId))) as QuotationRevisionDoc[];
  const index = revisionId ? rows.findIndex((r) => r._id.toHexString() === revisionId) : 0;
  const row = rows[index];
  const quotation = row && toCustomerQuotation(row);
  if (!row || !quotation) return null;
  // What they last agreed to, or were last shown, is what a change is measured against.
  const older = rows.slice(index + 1);
  const previous = (row.kind === "change_order" && older.find((r) => r.status === "accepted")) || older[0] || null;
  const before = previous?.document ?? null;
  const now = quotation.document;
  const dishes = (d: QuotationDocument) => new Map(d.menu.flat().map((x) => [x.en, x]));
  const booking = await scoped(Booking, me).findOne({ _id: row.bookingId }).select("status").lean();
  const [old, current] = [before ? dishes(before) : new Map<string, Text2>(), dishes(now)];
  return {
    quotation,
    previousNumber: previous?.displayNumber ?? null,
    changes: before
      ? compareQuotationLines(before.lines, now.lines).flatMap(({ line, previous: p, change }) =>
          change === "same" || line.group === "rounding"
            ? []
            : [{ id: line.id, label: line.label, change, beforePaise: p?.amountPaise ?? null, afterPaise: change === "removed" ? null : line.amountPaise }],
        )
      : [],
    totalBeforePaise: before?.totals.totalPaise ?? null,
    dishesAdded: before ? [...current].flatMap(([key, name]) => (old.has(key) ? [] : [name])) : [],
    dishesRemoved: before ? [...old].flatMap(([key, name]) => (current.has(key) ? [] : [name])) : [],
    guestsBefore: before && before.event.guests !== now.event.guests ? before.event.guests : null,
    history: rows.flatMap((r) => {
      const c = toCustomerQuotation(r);
      return c ? [{ id: c.id, number: c.number, status: c.status, sentAt: c.sentAt, totalPaise: c.document.totals.totalPaise }] : [];
    }),
    canAnswer: index === 0 && booking !== null && waitsForAnswer(row, booking.status),
    renewalAsked: index === 0 && row.response?.action === "renew",
  };
}
