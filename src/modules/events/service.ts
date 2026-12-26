import type { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { type BusinessContext, scoped, scopeFilter } from "@/lib/db/scoped";
import { EventType, Service } from "@/modules/catalog/model";
import type { DraftSaved, DraftSaveInput, PlanDraft } from "@/modules/menus/draft";
import { checkDishes, cleanDraft, priceOnServer } from "@/modules/menus/draft-server";
import { changeOwnDraft, type Customer, storeOwnDraft } from "@/modules/menus/service";
import { fitDraft, lockedPart, packageToPrice } from "@/modules/packages/base";
import { baseOf, copyOf, pricedParts } from "@/modules/packages/copy";
import { Package } from "@/modules/packages/model";
import { findPremium } from "@/modules/food/queries";
import { ServiceZone } from "@/modules/pricing/model";
import { Theme } from "@/modules/themes/model";
import type { EventKind } from "./constants";
import { EventPlan, type EventPlanDoc, type OwnPackage } from "./model";
import { planFields, planOf } from "./plan";

/* Drafts of catering bookings and of customers' own packages. Sending them as an enquiry is Phase 6. */

/** A draft of this customer and this kind. Sent and booked plans are not drafts any more. */
const ownDraft = (customer: Customer, kind: EventKind | null, filter: object) =>
  EventPlan.findOne(
    scopeFilter<EventPlanDoc>(customer, { ...filter, customerId: customer.customerId, status: "draft", ...(kind ? { kind } : {}) }),
  ).lean<EventPlanDoc>();

/** Everything named must be of this business. What can no longer be chosen may stay in a plan; for services the price says so. */
async function checkPlan(ctx: BusinessContext, draft: PlanDraft): Promise<void> {
  await checkDishes(ctx, draft.sections);
  const services = draft.services.map((s) => s.serviceId);
  const [known, eventType, zone, theme] = await Promise.all([
    scoped(Service, ctx, { includeArchived: true }).countDocuments({ _id: { $in: services } }),
    draft.eventTypeId ? scoped(EventType, ctx, { includeArchived: true }).findById(draft.eventTypeId) : true,
    draft.zoneId ? scoped(ServiceZone, ctx, { includeArchived: true }).findById(draft.zoneId) : true,
    draft.themeId ? scoped(Theme, ctx, { includeArchived: true }).findById(draft.themeId) : true,
  ]);
  if (known !== services.length || !eventType || !zone || !theme) throw new AppError("VALIDATION");
}

/** Catering on its own (PKG-02, BKG): type, guests, menu and extras; no other service comes with it. */
export async function saveCateringDraft(customer: Customer, input: DraftSaveInput): Promise<DraftSaved> {
  if (input.id && !(await ownDraft(customer, "catering", { _id: input.id }))) throw notFound();
  const draft: PlanDraft = { ...cleanDraft(input.draft), services: [], themeId: "", templateId: "" };
  await checkPlan(customer, draft);
  const { lastPrice, answer } = await priceOnServer(customer, draft, input.shown);
  const stored = await storeOwnDraft(EventPlan, customer, input, { ...planFields(draft), lastPrice }, { kind: "catering" });
  return { ...stored, ...answer };
}

const active = (customer: Customer, packageId: string | Types.ObjectId) =>
  scoped(Package, customer).findOne({ _id: packageId, status: "active" });

const goneError = () => new AppError("NOT_FOUND", { messageKey: "packages.errors.gone" });

/**
 * The customer's own version of a package (PKG-05, PKG-06). The rules and the base price come from the
 * copy kept on the server, never from the browser, and the package itself is only read.
 */
export async function savePackageDraft(customer: Customer, packageId: string, input: DraftSaveInput): Promise<DraftSaved> {
  const existing = await ownDraft(customer, "package", input.id ? { _id: input.id } : { draftKey: input.draftKey });
  if (input.id && !existing) throw notFound();
  let mine: OwnPackage | null = existing?.package ?? null;
  if (!mine) {
    const template = await active(customer, packageId);
    if (!template) throw goneError();
    mine = { packageId: template._id, packageRevision: template.revision, keptRevision: 0, copy: pricedParts(template) };
  }
  const draft: PlanDraft = { ...cleanDraft(input.draft), templateId: "" };
  await checkPlan(customer, draft);
  const copy = await copyOf(customer, mine.packageId.toHexString(), mine.copy);
  const premium = await findPremium(customer, draft.sections);
  if (lockedPart(draft, copy, (id) => premium.has(id))) throw new AppError("VALIDATION", { messageKey: "builder.errors.locked" });
  const { lastPrice, answer } = await priceOnServer(customer, draft, input.shown, packageToPrice(copy));
  const stored = await storeOwnDraft(EventPlan, customer, input, { ...planFields(draft), lastPrice }, { kind: "package", package: mine });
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
  await changeOwnDraft(EventPlan, customer, id, {
    ...planFields(draft),
    lastPrice,
    package: { packageId: template._id, packageRevision: template.revision, keptRevision: 0, copy: parts },
  });
}

/** "Keep mine": the notice goes away until the package changes again. */
export async function keepPackageDraft(customer: Customer, id: string): Promise<void> {
  const { template } = await updatedPackage(customer, id);
  await changeOwnDraft(EventPlan, customer, id, { "package.keptRevision": template.revision });
}

/** Out of the customer's list; kept in the archive (§19.3). Only drafts: a sent plan has to be cancelled. */
export async function deletePlanDraft(customer: Customer, id: string): Promise<void> {
  if (!(await ownDraft(customer, null, { _id: id }))) throw notFound();
  await changeOwnDraft(EventPlan, customer, id, { archivedAt: new Date(), status: "archived" });
}

/** When a customer's personal details are removed (SEC-12): plans that were never sent. Works inside the caller's transaction. */
export async function forgetPlanDrafts(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  await EventPlan.deleteMany({ businessId: ctx.businessId, customerId, status: { $in: ["draft", "archived"] } });
}
