import { toLocalDate } from "@/core/dates";
import { type EstimatedMargin, estimatedMargin } from "@/core/finance";
import { advanceOf, isDerivedLine, isPackagePart, type PriceLine, priceQuotation, type PricingSelection, type QuotationPrice } from "@/core/pricing";
import { type LineCost, quotationCosts } from "@/core/pricing/cost";
import { notFound } from "@/core/errors";
import { localPhone } from "@/core/validation";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { getTranslator, type Translate } from "@/lib/i18n/translator";
import type { BookingDoc } from "@/modules/bookings/model";
import { Business } from "@/modules/business/model";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { Service, ServiceCategory } from "@/modules/catalog/model";
import { Customer } from "@/modules/customers/model";
import { MenuItem } from "@/modules/food/model";
import { getCostConfig, getPricingConfig } from "@/modules/pricing/queries";
import { lineLabel } from "@/modules/pricing/view";
import type { DocumentLine, LineGroup, QuotationDocument } from "./document";
import { findQuotedPackage } from "./packages";
import type { QuoteInput } from "./schema";

/** Owner only, all of this: it holds costs. What customers get is `buildDocument()`. */
export interface Calculation {
  packageName: Text2 | null;
  price: QuotationPrice;
  costs: LineCost[];
  /** false while a cost is missing: the margin is then at most what it says */
  costsComplete: boolean;
  knownCostPaise: number;
  margin: EstimatedMargin | null;
  advancePaise: number;
}

type QuotedCase = Pick<BookingDoc, "eventDate" | "eventTypeId">;

export function selectionOf(booking: QuotedCase, input: QuoteInput, today = toLocalDate()): PricingSelection {
  return {
    guests: input.guests,
    today,
    eventDate: booking.eventDate ?? null,
    eventTypeId: booking.eventTypeId?.toHexString() ?? null,
    catering: input.cateringType
      ? {
          type: input.cateringType,
          guests: input.guests,
          menu: input.menu,
          components: input.components.map((c) => ({ key: c.key, ...(c.qty === null ? {} : { qty: c.qty }) })),
        }
      : null,
    services: input.services.map((s) => ({
      serviceId: s.serviceId,
      ...(s.ruleId ? { ruleId: s.ruleId } : {}),
      ...(s.qty === null ? {} : { qty: s.qty }),
    })),
    zoneId: input.zoneId || null,
  };
}

const both = (en: string, bn: string): Text2 => ({ en, bn: bn || en });

/** Prices a quotation from the owner's choices with today's rates (QT-02, QT-04). */
export async function calculate(owner: BusinessContext, booking: QuotedCase, input: QuoteInput): Promise<Calculation> {
  const [config, costConfig, pkg] = await Promise.all([
    getPricingConfig(owner),
    getCostConfig(owner),
    input.packageId ? findQuotedPackage(owner, input.packageId) : null,
  ]);
  if (input.packageId && !pkg) throw notFound();
  const selection = selectionOf(booking, input);
  const { discount } = input;
  const price = priceQuotation(config, selection, {
    overrides: Object.fromEntries(input.overrides.map((o) => [o.lineId, o.amountPaise])),
    lines: input.lines.map((l) => ({ id: l.id, name: both(l.nameEn, l.nameBn), amountPaise: l.amountPaise })),
    discount: discount && {
      kind: discount.kind,
      valueBp: discount.valueBp,
      valuePaise: discount.valuePaise,
      name: discount.nameEn ? both(discount.nameEn, discount.nameBn) : { en: "Special discount", bn: "বিশেষ ছাড়" },
    },
    noAutomaticDiscount: input.noAutomaticDiscount,
  }, pkg?.price);
  const costs = quotationCosts(costConfig, selection, price.lines, Object.fromEntries(input.costs.map((c) => [c.lineId, c.paise])));
  return {
    packageName: pkg?.name ?? null,
    price,
    costs: costs.lines,
    costsComplete: costs.complete,
    knownCostPaise: costs.knownPaise,
    margin: price.totals && estimatedMargin(price.totals, costs.knownPaise),
    advancePaise: price.totals ? advanceOf(price.totals.totalPaise, input.advance) : 0,
  };
}

/** A package is called by its own name, and a part of it that changed says how. */
function quotedLabel(line: PriceLine, packageName: Text2 | null, locale: "en" | "bn", t: Translate): string {
  if (line.kind === "package_base" && packageName) return packageName[locale] || packageName.en;
  const label = lineLabel(line, locale, t);
  return isPackagePart(line) && (line.name || line.component) ? `${t(`lines.${line.kind}`)}: ${label}` : label;
}

/** The customer-facing document of a priced quotation. Every field is listed by hand (SEC-03). */
export async function buildDocument(owner: BusinessContext, booking: BookingDoc, input: QuoteInput, calc: Calculation): Promise<QuotationDocument> {
  const { price, advancePaise, packageName } = calc;
  if (!price.totals || !price.ready) throw new TypeError("a quotation without all its prices has no document");
  const [business, customer, services, categories, dishes, en, bn] = await Promise.all([
    Business.findById(owner.businessId).lean(),
    scoped(Customer, owner, { includeArchived: true }).findById(booking.customerId),
    scoped(Service, owner, { includeArchived: true }).find({ _id: { $in: input.services.map((s) => s.serviceId) } }),
    scoped(ServiceCategory, owner, { includeArchived: true }).find(),
    scoped(MenuItem, owner, { includeArchived: true }).find({ _id: { $in: input.menu.flatMap((m) => m.dishIds) } }),
    getTranslator("en", "pricing"),
    getTranslator("bn", "pricing"),
  ]);
  const dishName = new Map(dishes.map((d) => [d._id.toHexString(), text2({ en: d.nameEn, bn: d.nameBn })]));
  const slug = new Map(categories.map((c) => [c._id.toHexString(), c.slug]));
  const service = new Map(services.map((s) => [s._id.toHexString(), s]));

  const groupOf = (line: PriceLine): LineGroup => {
    if (isPackagePart(line)) return "package";
    switch (line.kind === "package_added" ? (line.component ? "component" : "service") : line.kind) {
      case "food":
      case "premium":
      case "counter":
        return "food";
      case "serving":
        return "serving";
      case "component":
        return line.component === "serving_staff" ? "serving" : line.component === "transport" ? "transport" : "catering";
      case "transport":
        return "transport";
      case "tax":
        return "tax";
      case "rounding":
        return "rounding";
      case "discount":
      case "owner_discount":
        return "discount";
      case "service":
      case "service_extra": {
        const row = service.get(line.id.split(":")[1] ?? "");
        const category = row && slug.get(row.categoryId.toHexString());
        if (row?.isAddOn) return "addon";
        if (category === "decoration" || category === "flower-decoration") return "decoration";
        return category === "photography-videography" ? "photography" : "other";
      }
      default:
        return "other";
    }
  };
  const lines = price.lines.map((line): DocumentLine => ({
    id: line.id,
    group: groupOf(line),
    label: { en: quotedLabel(line, packageName, "en", en), bn: quotedLabel(line, packageName, "bn", bn) },
    // A difference is not "so many times so much".
    qty: isPackagePart(line) ? null : line.qty,
    unitPaise: isPackagePart(line) ? null : line.unitPaise,
    amountPaise: line.amountPaise!,
  }));
  const { catering, totals } = price;
  const charged = price.lines.filter((l) => !isPackagePart(l));
  const inPackage = {
    services: packageName ? input.services.filter((s) => !charged.some((l) => l.id.split(":")[1] === s.serviceId)) : [],
    extras: packageName ? input.components.map((c) => c.key).filter((key) => !charged.some((l) => l.component === key)) : [],
  };
  return {
    business: {
      name: text2(business?.name),
      phone: localPhone(business?.phone ?? ""),
      email: business?.email ?? "",
      address: text2(business?.address),
    },
    customer: { name: customer?.name ?? "", phone: localPhone(customer?.phone ?? ""), email: customer?.email ?? "" },
    event: {
      name: text2(booking.eventName),
      date: booking.eventDate ?? null,
      startTime: booking.startTime ?? null,
      endTime: booking.endTime ?? null,
      place: booking.place,
      guests: input.guests,
    },
    catering: catering && {
      type: catering.type,
      itemCount: catering.itemCount,
      // In a package the ordinary plate rate is not what they pay.
      perPlatePaise: packageName ? null : catering.perPlatePaise,
    },
    menu:
      catering && catering.type !== "SERVING_ONLY"
        ? input.menu.map((slot) => (slot.rule === "alternatives" ? slot.dishIds : slot.dishIds.slice(0, 1)).flatMap((id) => dishName.get(id) ?? []))
        : [],
    included: [...new Set([...price.included, ...inPackage.extras])],
    packageServices: inPackage.services.flatMap((s) => {
      const row = service.get(s.serviceId);
      return row ? [text2(row.name)] : [];
    }),
    lines,
    totals,
    taxIncluded: price.includedTaxPaise ? text2((await getPricingConfig(owner)).tax.label) : null,
    advancePaise,
    duePaise: totals.totalPaise - advancePaise,
    terms: both(input.termsEn || input.termsBn, input.termsBn),
    message: input.message,
  };
}

/** One line of the owner's view: price, cost and what is left. */
export interface OwnerLine {
  id: string;
  label: string;
  amountPaise: number | null;
  qty: number | null;
  unitPaise: number | null;
  derived: boolean;
  own: boolean;
  costPaise: number | null;
  costIsOwn: boolean;
  /** a change of the package: what it costs is part of the package's own line */
  costInPackage: boolean;
  marginPaise: number | null;
}

export async function ownerLines(calc: Calculation): Promise<OwnerLine[]> {
  const t = await getTranslator("en", "pricing");
  const cost = new Map(calc.costs.map((c) => [c.id, c]));
  return calc.price.lines.map((line) => {
    const c = cost.get(line.id);
    const costInPackage = isPackagePart(line) && line.kind !== "package_base" && c?.source !== "owner";
    const costPaise = costInPackage ? null : (c?.paise ?? null);
    return {
      id: line.id,
      label: quotedLabel(line, calc.packageName, "en", t),
      amountPaise: line.amountPaise,
      qty: isPackagePart(line) ? null : line.qty,
      unitPaise: isPackagePart(line) ? null : line.unitPaise,
      derived: isDerivedLine(line),
      own: calc.price.overridden.includes(line.id),
      costPaise,
      costIsOwn: c?.source === "owner",
      costInPackage,
      marginPaise: c && costPaise !== null && line.amountPaise !== null ? line.amountPaise - costPaise : null,
    };
  });
}
