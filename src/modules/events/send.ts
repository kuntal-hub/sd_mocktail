import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { AppError, conflict, notFound } from "@/core/errors";
import type { PriceResult, PricingConfig } from "@/core/pricing";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped, scopeFilter } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import type { Locale } from "@/lib/i18n/routing";
import { checkDate } from "@/modules/bookings/availability";
import { readCaseServices } from "@/modules/bookings/service";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { listEventTypes, listPublicCategories, listPublicServices } from "@/modules/catalog/queries";
import { getCustomerRecord } from "@/modules/customers/queries";
import { createEnquiry, type NewEnquiry } from "@/modules/enquiries/service";
import type { RequestedPlan } from "@/modules/enquiries/requested-plan";
import { draftCatering, type DraftSaveInput, hasFood, type PlanDraft, priceDraft, samePrice } from "@/modules/menus/draft";
import { menuWords } from "@/modules/menus/queries";
import type { Customer } from "@/modules/menus/service";
import { sendQueuedEmails } from "@/modules/notifications/service";
import { packageToPrice } from "@/modules/packages/base";
import { copyOf } from "@/modules/packages/copy";
import { Package } from "@/modules/packages/model";
import { getPricingConfig } from "@/modules/pricing/queries";
import { runIdempotent } from "@/modules/system/service";
import { Theme } from "@/modules/themes/model";
import { EventPlan, type EventPlanDoc } from "./model";
import { planOf } from "./plan";
import { missingToSend } from "./ready";
import { undecided } from "./wizard";

/* A finished draft becomes an enquiry (BME-06). Everything is read and priced again here: the browser only says which plan. */

export interface SendPlanInput {
  id: string;
  /** the version on the screen: what is sent is what the person saw */
  version: number;
  /** the price on the screen; another one is refused, so nobody asks for something at a price they did not see */
  shown: DraftSaveInput["shown"];
  locale: Locale;
}
export interface PlanSent {
  number: string;
  bookingId: string;
}

const own = (customer: Customer, id: string) =>
  EventPlan.findOne(scopeFilter<EventPlanDoc>(customer, { _id: id, customerId: customer.customerId })).lean<EventPlanDoc>();

/** Null for a draft. */
const receipt = (plan: Pick<EventPlanDoc, "enquiryNumber" | "bookingId">): PlanSent | null =>
  plan.enquiryNumber && plan.bookingId ? { number: plan.enquiryNumber, bookingId: plan.bookingId.toHexString() } : null;

/** A choice that was taken off the website while the plan was open. */
const changed = () => new AppError("UNAVAILABLE", { messageKey: "event.send.errors.changed" });

/**
 * Sends a plan once. Tapping twice, two open tabs and a repeated request after a lost answer all get the
 * number of the first one: the plan itself is the key, and a sent plan stays sent (IMP-15).
 */
export async function sendPlan(customer: Customer, input: SendPlanInput): Promise<PlanSent> {
  await connectDb();
  const plan = await own(customer, input.id);
  if (!plan) throw notFound();
  const before = receipt(plan);
  if (before) return before;
  if (plan.version !== input.version) throw conflict();

  const draft = planOf(plan);
  const [config, pkg, person] = await Promise.all([
    getPricingConfig(customer),
    plan.package ? copyOf(customer, plan.package.packageId.toHexString(), plan.package.copy) : null,
    getCustomerRecord(customer, customer.customerId.toHexString()),
  ]);
  if (!person) throw notFound();
  const today = toLocalDate();
  const result = priceDraft(config, draft, today, pkg && packageToPrice(pkg));
  if (missingToSend(plan.kind, draft, result.issues, today).length > 0) {
    throw new AppError("VALIDATION", { messageKey: "event.send.errors.incomplete" });
  }
  // A full or closed day is no reason to refuse (BME-05); a day that is too near is (BME-04).
  if (draft.eventDate && (await checkDate(customer, draft.eventDate)) === "too_soon") {
    throw new AppError("VALIDATION", { messageKey: "event.send.errors.tooSoon" });
  }
  if (input.shown && !samePrice(input.shown, result)) throw new AppError("PRICE_CHANGED");

  const enquiry = await toEnquiry(customer, plan, draft, config, result);
  const emails = await withTransaction(async () => {
    let queued: Types.ObjectId[] = [];
    await runIdempotent(customer, { scope: "event_plan", key: input.id, userId: customer.userId }, async () => {
      const created = await createEnquiry(customer, {
        ...enquiry,
        sentBy: { role: "customer", userId: customer.userId },
        customerId: customer.customerId,
        contact: { name: person.name, phone: person.phone || null, email: person.email || null },
        locale: input.locale,
      });
      const sent = await EventPlan.findOneAndUpdate(
        { _id: plan._id, businessId: customer.businessId, status: "draft", version: plan.version },
        { $set: { status: "submitted", enquiryNumber: created.number, bookingId: created.bookingId, submittedAt: new Date() }, $inc: { version: 1 } },
      ).lean();
      if (!sent) throw conflict(); // changed in another tab meanwhile: nothing is sent
      queued = created.emails;
      return created.number;
    });
    return queued;
  });
  await sendQueuedEmails(customer, emails);
  const done = receipt((await own(customer, input.id))!);
  if (!done) throw conflict();
  return done;
}

/** The plan in words and numbers of today, and the case it opens. */
async function toEnquiry(
  ctx: BusinessContext,
  plan: EventPlanDoc,
  draft: PlanDraft,
  config: PricingConfig,
  result: PriceResult,
): Promise<Pick<NewEnquiry, "source" | "request" | "event" | "services" | "preferredVendorIds">> {
  const [eventTypes, categories, services, theme, template] = await Promise.all([
    listEventTypes(ctx),
    listPublicCategories(ctx),
    listPublicServices(ctx),
    draft.themeId ? scoped(Theme, ctx, { includeArchived: true }).findById(draft.themeId) : null,
    plan.package ? scoped(Package, ctx, { includeArchived: true }).findById(plan.package.packageId) : null,
  ]);
  const eventType = eventTypes.find((e) => e.id === draft.eventTypeId);
  const food = hasFood(draft);
  const groups = categories.map((c) => ({ id: c.id, key: c.illustrationKey }));
  const chosen = draft.services.map((mine) => {
    const service = services.find((s) => s.id === mine.serviceId);
    if (!service) throw changed();
    return { ...mine, categoryId: service.category.id, name: service.name };
  });
  const wanted = new Set([
    ...draft.categoryIds,
    ...chosen.map((s) => s.categoryId),
    ...(food ? groups.filter((g) => g.key === "catering").map((g) => g.id) : []),
  ]);
  const wantedCategories = categories.filter((c) => wanted.has(c.id));
  if (!eventType || wantedCategories.length !== wanted.size) throw changed();

  const named = ({ slug, name }: { slug: string; name: Text2 }) => ({ slug, name });
  const cateringId = groups.find((g) => g.key === "catering")?.id;
  const catering = food ? draftCatering(draft) : null;
  const components = catering ? draft.components.map(({ key, qty }) => ({ key, qty })) : [];
  const variant = (serviceId: string, ruleId: string): Text2 | null => {
    const rule = config.services[serviceId]?.rules.find((r) => r.id === ruleId);
    return rule && (rule.name.en || rule.name.bn) ? text2(rule.name) : null;
  };
  const zone = draft.zoneId ? config.zones[draft.zoneId] : undefined;
  const requested: RequestedPlan = {
    setting: draft.setting || null,
    diet: draft.diet || null,
    startTime: draft.startTime || null,
    endTime: draft.endTime || null,
    zone: zone ? text2(zone.name) : null,
    catering: catering && {
      type: draft.cateringType,
      menu: (await menuWords(ctx, draft.sections, "served")).map((s) => ({ title: text2(s.title), places: s.places })),
      components,
    },
    services: chosen.map((s) => ({ name: s.name, variant: variant(s.serviceId, s.ruleId), qty: s.qty })),
    undecided: undecided(draft, groups, services.map((s) => ({ id: s.id, categoryId: s.category.id, addOnKind: s.addOnKind }))).map(
      (id) => categories.find((c) => c.id === id)!.name,
    ),
    package: plan.package && { packageId: plan.package.packageId.toHexString(), name: text2(template?.name), revision: plan.package.packageRevision },
    budget: draft.budget.mode === "" || draft.budget.maxPaise === null ? null : draft.budget,
    price: {
      status: result.status,
      totalPaise: result.totalPaise,
      configVersion: result.version,
      lines: result.lines.map(({ id, kind, name, component, amountPaise, qty, unitPaise }) => ({ id, kind, name, component, amountPaise, qty, unitPaise })),
    },
    choices: {
      cateringType: catering ? draft.cateringType : "",
      menu: catering ? catering.menu.map(({ key, rule, dishIds }) => ({ key, rule, dishIds: [...dishIds] })) : [],
      components,
      services: draft.services.map(({ serviceId, ruleId, qty }) => ({ serviceId, ruleId, qty })),
    },
  };
  return {
    source: plan.kind,
    preferredVendorIds: plan.preferredVendorIds,
    request: {
      eventType: named(eventType),
      eventDate: draft.eventDate || null,
      place: [draft.venue, draft.place].filter(Boolean).join(", "),
      guestCount: draft.guests,
      categories: wantedCategories.map(named),
      service: null,
      theme: theme && named({ slug: theme.slug, name: text2(theme.name) }),
      dishes: [],
      message: draft.notes || null,
      plan: requested,
    } as unknown as NewEnquiry["request"],
    event: {
      typeId: new Types.ObjectId(eventType.id),
      name: eventType.name,
      startTime: draft.startTime || null,
      endTime: draft.endTime || null,
      zoneId: draft.zoneId ? new Types.ObjectId(draft.zoneId) : null,
    },
    // One row for each category: vendors are asked by category. Several services of one category stay
    // together in it, and the request keeps their names.
    services: await readCaseServices(
      ctx,
      wantedCategories.map((c) => {
        const mine = chosen.filter((s) => s.categoryId === c.id);
        const only = mine.length === 1 && !(food && c.id === cateringId) ? mine[0]!.serviceId : "";
        return { categoryId: c.id, serviceId: only, fulfilment: "" as const };
      }),
    ),
  };
}
