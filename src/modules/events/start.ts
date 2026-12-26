import type { BusinessContext } from "@/lib/db/scoped";
import { phoneText } from "@/modules/business/site";
import { listEventTypes } from "@/modules/catalog/queries";
import { getCustomerRecord } from "@/modules/customers/queries";
import type { PlanChoices } from "@/modules/menus/builder-setup";
import type { PlanDraft } from "@/modules/menus/draft";
import type { CustomerContext } from "@/modules/menus/queries";
import { listPublicThemes } from "@/modules/themes/queries";
import type { Contact } from "./components/send-plan";
import { toggleCategory } from "./wizard";

type Query = Record<string, string | string[] | undefined>;

/**
 * An event that begins with something chosen on the website: an occasion, a theme (THM-03) or a kind of
 * service, each by its address. Unknown names are ignored. Null when nothing was asked for.
 */
export async function startingEvent(ctx: BusinessContext, empty: PlanDraft, choices: PlanChoices, query: Query): Promise<PlanDraft | null> {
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
