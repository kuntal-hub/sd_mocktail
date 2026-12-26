import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import type { ShareDays } from "@/core/share";
import { type BusinessContext, scoped, scopeFilter } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { EventType, Service, ServiceCategory } from "@/modules/catalog/model";
import { type DraftSaved, type DraftSaveInput, NO_BUDGET, type PlanDraft } from "@/modules/menus/draft";
import { checkDishes, cleanDraft, priceOnServer } from "@/modules/menus/draft-server";
import { changeOwnDraft, type Customer, storeOwnDraft } from "@/modules/menus/service";
import { fitDraft, lockedPart, packageToPrice } from "@/modules/packages/base";
import { baseOf, copyOf, pricedParts } from "@/modules/packages/copy";
import { Package } from "@/modules/packages/model";
import { findPremium } from "@/modules/food/queries";
import { ServiceZone } from "@/modules/pricing/model";
import { createShareLink, forgetShareLinks } from "@/modules/shares/service";
import { Theme } from "@/modules/themes/model";
import type { EventKind } from "./constants";
import { EventPlan, type EventPlanDoc, type OwnPackage } from "./model";
import { planFields, planOf } from "./plan";

/* Drafts of events, single services, catering bookings and customers' own packages. send.ts makes enquiries of them. */

/** A draft of this customer and this kind. Sent and booked plans are not drafts any more. */
const ownDraft = (customer: Customer, kind: EventKind | null, filter: object) =>
  EventPlan.findOne(
    scopeFilter<EventPlanDoc>(customer, { ...filter, customerId: customer.customerId, status: "draft", ...(kind ? { kind } : {}) }),
  ).lean<EventPlanDoc>();

const DRAFT = { status: "draft" };

/**
 * The plan a save is meant for; null for a first save. A plan that was sent is refused by name: a page
 * that was still open, or a save that arrives late, must not change what the owner is working on.
 */
async function planToSave(customer: Customer, kind: EventKind, input: Pick<DraftSaveInput, "id" | "draftKey">): Promise<EventPlanDoc | null> {
  const mine = input.id ? { _id: input.id } : { draftKey: input.draftKey };
  const row = await EventPlan.findOne(scopeFilter<EventPlanDoc>(customer, { ...mine, customerId: customer.customerId })).lean<EventPlanDoc>();
  if (row?.status === "submitted" || row?.status === "booked") throw new AppError("NOT_FOUND", { messageKey: "builder.errors.sent" });
  if (row ? row.kind !== kind : input.id) throw notFound();
  return row;
}

/** What only the event builder asks for. */
const NOT_ASKED = { categoryIds: [], optionalIds: [], budget: NO_BUDGET, allocations: [], step: 1 } satisfies Partial<PlanDraft>;

/** Everything named must be of this business. What can no longer be chosen may stay in a plan; for services the price says so. */
async function checkPlan(ctx: BusinessContext, draft: PlanDraft): Promise<void> {
  await checkDishes(ctx, draft.sections);
  const services = draft.services.map((s) => s.serviceId);
  const categories = [...new Set([...draft.categoryIds, ...draft.allocations.map((a) => a.categoryId)])];
  const [known, knownCategories, eventType, zone, theme] = await Promise.all([
    scoped(Service, ctx, { includeArchived: true }).countDocuments({ _id: { $in: services } }),
    scoped(ServiceCategory, ctx, { includeArchived: true }).countDocuments({ _id: { $in: categories } }),
    draft.eventTypeId ? scoped(EventType, ctx, { includeArchived: true }).findById(draft.eventTypeId) : true,
    draft.zoneId ? scoped(ServiceZone, ctx, { includeArchived: true }).findById(draft.zoneId) : true,
    draft.themeId ? scoped(Theme, ctx, { includeArchived: true }).findById(draft.themeId) : true,
  ]);
  const optional = draft.optionalIds.every((id) => services.includes(id));
  if (known !== services.length || knownCategories !== categories.length || !optional || !eventType || !zone || !theme) {
    throw new AppError("VALIDATION");
  }
}

/** The whole event (BME-01). Food is wanted as soon as its category is; it gets a price once there is a menu. */
export async function saveEventPlan(customer: Customer, input: DraftSaveInput): Promise<DraftSaved> {
  const draft: PlanDraft = { ...cleanDraft(input.draft), catering: input.draft.catering === "none" ? "none" : "open", templateId: "" };
  return savePlan(customer, "wizard", input, draft);
}

/** One service without an event around it (BKG-01, PKG-01): only services, all of one category. */
export async function saveServicePlan(customer: Customer, input: DraftSaveInput): Promise<DraftSaved> {
  const draft: PlanDraft = {
    ...cleanDraft(input.draft),
    ...NOT_ASKED,
    categoryIds: input.draft.categoryIds,
    catering: "none",
    sections: [],
    components: [],
    templateId: "",
  };
  const rows = await scoped(Service, customer, { includeArchived: true }).find({ _id: { $in: draft.services.map((s) => s.serviceId) } });
  if (draft.categoryIds.length !== 1 || rows.some((s) => s.categoryId.toHexString() !== draft.categoryIds[0])) throw new AppError("VALIDATION");
  return savePlan(customer, "single_service", input, draft);
}

async function savePlan(customer: Customer, kind: EventKind, input: DraftSaveInput, draft: PlanDraft): Promise<DraftSaved> {
  await planToSave(customer, kind, input);
  await checkPlan(customer, draft);
  const { lastPrice, answer } = await priceOnServer(customer, draft, input.shown);
  const stored = await storeOwnDraft(EventPlan, customer, input, { ...planFields(draft), lastPrice }, { kind }, DRAFT);
  return { ...stored, ...answer };
}

/** Catering on its own (PKG-02, BKG): type, guests, menu and extras; no other service comes with it. */
export async function saveCateringDraft(customer: Customer, input: DraftSaveInput): Promise<DraftSaved> {
  const draft: PlanDraft = { ...cleanDraft(input.draft), ...NOT_ASKED, catering: "required", services: [], themeId: "", templateId: "" };
  return savePlan(customer, "catering", input, draft);
}

const active = (customer: Customer, packageId: string | Types.ObjectId) =>
  scoped(Package, customer).findOne({ _id: packageId, status: "active" });

const goneError = () => new AppError("NOT_FOUND", { messageKey: "packages.errors.gone" });

/**
 * The customer's own version of a package (PKG-05, PKG-06). The rules and the base price come from the
 * copy kept on the server, never from the browser, and the package itself is only read.
 */
export async function savePackageDraft(customer: Customer, packageId: string, input: DraftSaveInput): Promise<DraftSaved> {
  const existing = await planToSave(customer, "package", input);
  let mine: OwnPackage | null = existing?.package ?? null;
  if (!mine) {
    const template = await active(customer, packageId);
    if (!template) throw goneError();
    mine = { packageId: template._id, packageRevision: template.revision, keptRevision: 0, copy: pricedParts(template) };
  }
  const draft: PlanDraft = { ...cleanDraft(input.draft), ...NOT_ASKED, catering: "required", templateId: "" };
  await checkPlan(customer, draft);
  const copy = await copyOf(customer, mine.packageId.toHexString(), mine.copy);
  const premium = await findPremium(customer, draft.sections);
  if (lockedPart(draft, copy, (id) => premium.has(id))) throw new AppError("VALIDATION", { messageKey: "builder.errors.locked" });
  const { lastPrice, answer } = await priceOnServer(customer, draft, input.shown, packageToPrice(copy));
  const stored = await storeOwnDraft(EventPlan, customer, input, { ...planFields(draft), lastPrice }, { kind: "package", package: mine }, DRAFT);
  return { ...stored, ...answer };
}

async function updatedPackage(customer: Customer, id: string) {
  const plan = await ownDraft(customer, "package", { _id: id });
  if (!plan?.package) throw notFound();
  const template = await active(customer, plan.package.packageId);
  if (!template) throw goneError();
  return { plan, mine: plan.package, template };
}

/** "Bring in what is new": untouched parts follow the package, the customer's own changes stay (PKG-06). */
export async function refreshPackageDraft(customer: Customer, id: string): Promise<void> {
  const { plan, mine, template } = await updatedPackage(customer, id);
  const parts = pricedParts(template);
  const copy = await copyOf(customer, template._id.toHexString(), parts);
  const before = planOf(plan);
  const premium = await findPremium(customer, before.sections);
  const draft = fitDraft(before, copy, baseOf(mine.copy.baseSet), (dish) => premium.has(dish));
  const { lastPrice } = await priceOnServer(customer, draft, null, packageToPrice(copy));
  const refreshed = { packageId: template._id, packageRevision: template.revision, keptRevision: 0, copy: parts };
  await changeOwnDraft(EventPlan, customer, id, { ...planFields(draft), lastPrice, package: refreshed }, DRAFT);
}

/** "Keep mine": the notice goes away until the package changes again. */
export async function keepPackageDraft(customer: Customer, id: string): Promise<void> {
  const { template } = await updatedPackage(customer, id);
  await changeOwnDraft(EventPlan, customer, id, { "package.keptRevision": template.revision }, DRAFT);
}

/** Out of the customer's list; kept in the archive (§19.3). Only drafts: a sent plan has to be cancelled. */
export async function deletePlanDraft(customer: Customer, id: string): Promise<void> {
  if (!(await ownDraft(customer, null, { _id: id }))) throw notFound();
  await withTransaction(async () => {
    await changeOwnDraft(EventPlan, customer, id, { archivedAt: new Date(), status: "archived" }, DRAFT);
    await forgetShareLinks(customer, "event", [new Types.ObjectId(id)]);
  });
}

/** A private, view-only link to one of the customer's own plans (BME, step 10). */
export async function shareOwnPlan(customer: Customer, id: string, days: ShareDays): Promise<string> {
  if (!(await ownDraft(customer, null, { _id: id }))) throw notFound();
  return (await createShareLink(customer, { kind: "event", resourceId: new Types.ObjectId(id), days })).token;
}

/**
 * When a customer's personal details are removed (SEC-12): plans that were never sent go completely, sent
 * ones lose the customer's own words. Works inside the caller's transaction.
 */
export async function forgetPlanDrafts(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  const all = await EventPlan.find({ businessId: ctx.businessId, customerId }, { _id: 1 }).lean();
  await forgetShareLinks(ctx, "event", all.map((r) => r._id));
  await EventPlan.deleteMany({ businessId: ctx.businessId, customerId, status: { $in: ["draft", "archived"] } });
  await EventPlan.updateMany(
    { businessId: ctx.businessId, customerId },
    { $set: { title: "", "details.specialRequirements": "", "details.venue": "", "details.place": "" }, $inc: { version: 1 } },
  );
}
