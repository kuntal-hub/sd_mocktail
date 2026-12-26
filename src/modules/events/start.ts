import { getTranslations } from "next-intl/server";
import { linesUpTo } from "@/core/concepts";
import type { BusinessContext } from "@/lib/db/scoped";
import { phoneText } from "@/modules/business/site";
import { listEventTypes } from "@/modules/catalog/queries";
import { getConcept } from "@/modules/concepts/queries";
import type { ConceptValues } from "@/modules/concepts/schema";
import { getCustomerRecord } from "@/modules/customers/queries";
import type { PlanChoices } from "@/modules/menus/builder-setup";
import type { PlanDraft } from "@/modules/menus/draft";
import type { CustomerContext } from "@/modules/menus/queries";
import { listPublicThemes } from "@/modules/themes/queries";
import type { Contact } from "./components/send-plan";
import { toggleCategory } from "./wizard";

type Query = Record<string, string | string[] | undefined>;

/** A plan that begins with a look from the design studio (AI-05). Its words go into the wishes, where the customer and we can read them. */
async function eventWithLook(empty: PlanDraft, choices: PlanChoices, look: ConceptValues): Promise<PlanDraft> {
  const [t, area] = await Promise.all([getTranslations("studio.notes"), getTranslations("studio.areas")]);
  const colours = look.palette.map((c) => c.name).filter(Boolean);
  const lines = [
    t("look", { name: look.name }),
    ...(colours.length > 0 ? [t("colours", { names: colours.join(", ") })] : []),
    ...look.areas.filter((a) => a.text).map((a) => `${area(a.area)}: ${a.text}`),
    ...(look.menuMood ? [t("menuMood", { text: look.menuMood })] : []),
  ];
  // Only what can still be chosen: a theme or a service the owner has taken off stays with the look alone.
  const services = choices.services.filter((s) => look.serviceIds.includes(s.id));
  const wanted = choices.categories.filter((c) => services.some((s) => s.categoryId === c.id) || c.key === "decoration");
  const draft: PlanDraft = {
    ...empty,
    eventTypeId: choices.eventTypes.some((e) => e.id === look.eventTypeId) ? look.eventTypeId : "",
    themeId: choices.themes.some((x) => x.id === look.themeId) ? look.themeId : "",
    setting: look.setting,
    notes: linesUpTo(lines, 2000),
  };
  const withCategories = wanted.reduce((d, category) => ({ ...d, ...toggleCategory(d, category, choices.services) }), draft);
  return { ...withCategories, services: services.map((s) => ({ serviceId: s.id, ruleId: "", qty: null })) };
}

/**
 * An event that begins with something chosen on the website: an occasion, a theme (THM-03) or a kind of
 * service, each by its address. Unknown names are ignored. Null when nothing was asked for.
 */
export async function startingEvent(ctx: BusinessContext, empty: PlanDraft, choices: PlanChoices, query: Query, customer: CustomerContext | null = null): Promise<PlanDraft | null> {
  const look = customer && typeof query.concept === "string" ? await getConcept(customer, query.concept) : null;
  if (look) return eventWithLook(empty, choices, look);
  const [eventTypes, themes] = await Promise.all([
    query.event ? listEventTypes(ctx) : [],
    query.theme ? listPublicThemes(ctx) : [],
  ]);
  const eventType = eventTypes.find((e) => e.slug === query.event);
  const theme = themes.find((x) => x.slug === query.theme);
  const wanted = choices.categories.filter((c) => c.slug === query.service || (theme && c.key === "decoration"));
  if (!eventType && !theme && wanted.length === 0) return null;
  const draft = { ...empty, eventTypeId: eventType?.id ?? "", themeId: theme?.id ?? "" };
  return wanted.reduce((d, category) => ({ ...d, ...toggleCategory(d, category, choices.services) }), draft);
}

/** How we will answer the customer, shown before they send a request. */
export async function sendContact(customer: CustomerContext): Promise<Contact | null> {
  const person = await getCustomerRecord(customer, customer.customerId.toHexString());
  return person && { name: person.name, phone: person.phone ? phoneText(person.phone) : "", email: person.email };
}
