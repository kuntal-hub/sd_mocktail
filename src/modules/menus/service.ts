import { type Model, type QueryFilter, Types } from "mongoose";
import { limits } from "@/config/limits";
import type { FieldChange } from "@/core/audit";
import { AppError, conflict, notFound } from "@/core/errors";
import { newRequestKey } from "@/core/money-form";
import type { ShareDays } from "@/core/share";
import { type BusinessContext, scopeFilter } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { updateVersioned } from "@/lib/db/versioned";
import { MenuItem } from "@/modules/food/model";
import { l10n, type OwnerContext, pick } from "@/modules/pricing/service";
import { freeSlug } from "@/modules/pricing/slug";
import { createShareLink, forgetShareLinks } from "@/modules/shares/service";
import { recordAudit } from "@/modules/system/service";
import type { MenuStatus } from "./constants";
import { type DraftSaved, type DraftSaveInput, emptyDraft } from "./draft";
import { checkDishes, cleanDraft, priceOnServer, storedSections } from "./draft-server";
import { sectionsFromForm } from "./form-sections";
import { MenuTemplate, type MenuTemplateDoc, type OwnDraftFields, SavedMenu, type SavedMenuDoc } from "./model";
import type { CustomerContext } from "./queries";
import type { MenuTemplateInput } from "./schema";
import { SEED_MENU } from "./seed-data";

const log = (
  owner: OwnerContext,
  action: string,
  entityId: string,
  change: { before?: Record<string, unknown> | null; after?: Record<string, unknown>; changes?: FieldChange[] },
) => recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "content", action, entity: "menuTemplate", entityId, ...change });

export async function saveMenuTemplate(owner: OwnerContext, input: MenuTemplateInput): Promise<string> {
  const after = {
    name: l10n(input.nameEn, input.nameBn),
    description: l10n(input.descriptionEn, input.descriptionBn, true),
    suggestedCateringType: input.suggestedCateringType || null,
    suggestedGuests: input.suggestedGuests,
    featured: input.featured,
    sections: sectionsFromForm(input.sections),
  };
  return withTransaction(async () => {
    const names = await dishNames(owner, after.sections);
    if (!input.id) {
      const id = await add(owner, { ...after, slug: await freeSlug(MenuTemplate, owner, input.nameEn) });
      await log(owner, "menu.added", id, { changes: [{ field: after.name.en, from: null, to: "added" }] });
      return id;
    }
    const old = await MenuTemplate.findOne({ _id: input.id, businessId: owner.businessId, archivedAt: null }).lean<MenuTemplateDoc>();
    if (!old) throw notFound();
    if (old.status === "active" && countSlots(after.sections) === 0) throw emptyMenu();
    await updateVersioned(MenuTemplate, owner, input.id, input.version, { $set: after });
    // Sections are written as dish names: ids would tell the owner nothing in the change log.
    const oldNames = await dishNames(owner, old.sections, true);
    await log(owner, "menu.changed", input.id, {
      before: { ...pick(old, after), sections: asText(old.sections, oldNames) },
      after: { ...after, sections: asText(after.sections, names) },
    });
    return input.id;
  });
}

const countSlots = (sections: { slots: unknown[] }[]) => sections.reduce((n, s) => n + s.slots.length, 0);
const emptyMenu = () => new AppError("VALIDATION", { messageKey: "pricing.errors.noChoice" });

type Sections = Pick<MenuTemplateDoc, "sections">["sections"];

/** Every dish must be one of this business; `old` menus may still hold archived ones. */
export async function dishNames(owner: OwnerContext, sections: Sections, old = false): Promise<Map<string, string>> {
  const ids = new Set(sections.flatMap((s) => s.slots.flatMap((slot) => slot.options.map((o) => o.menuItemId.toHexString()))));
  const rows = await MenuItem.find({ businessId: owner.businessId, _id: { $in: [...ids] } }, { nameEn: 1 }).lean();
  if (!old && rows.length !== ids.size) throw notFound();
  return new Map(rows.map((r) => [r._id.toHexString(), r.nameEn]));
}

/** A menu as the change log shows it. */
export const asText = (sections: Sections, names: Map<string, string>): string[] =>
  sections.map((s) => {
    const slots = s.slots.map((slot) => slot.options.map((o) => names.get(o.menuItemId.toHexString()) ?? "?").join(" / "));
    return `${s.title.en}: ${slots.join(", ")}`;
  });

async function add(owner: OwnerContext, values: Partial<MenuTemplateDoc>): Promise<string> {
  const [row] = await MenuTemplate.create([{ ...values, status: "draft", businessId: owner.businessId, createdBy: owner.userId }]);
  return row!._id.toHexString();
}

/** A copy starts as a draft, so it is not on the website before the owner has looked at it. */
export async function duplicateMenuTemplate(owner: OwnerContext, id: string): Promise<string> {
  return withTransaction(async () => {
    const row = await MenuTemplate.findOne({ _id: id, businessId: owner.businessId }).lean<MenuTemplateDoc>();
    if (!row) throw notFound();
    const name = { en: `${row.name.en} (copy)`, bn: row.name.bn ? `${row.name.bn} (কপি)` : "" };
    const copy = await add(owner, {
      name,
      slug: await freeSlug(MenuTemplate, owner, name.en),
      description: row.description,
      suggestedCateringType: row.suggestedCateringType,
      suggestedGuests: row.suggestedGuests,
      sections: row.sections,
    });
    await log(owner, "menu.copied", copy, { changes: [{ field: name.en, from: null, to: `copy of ${row.name.en}` }] });
    return copy;
  });
}

export async function setMenuStatus(owner: OwnerContext, id: string, status: MenuStatus): Promise<void> {
  await withTransaction(async () => {
    const row = await MenuTemplate.findOneAndUpdate(
      { _id: id, businessId: owner.businessId },
      { $set: { status, archivedAt: status === "archived" ? new Date() : null }, $inc: { version: 1 } },
    ).lean<MenuTemplateDoc>();
    if (!row) throw notFound();
    if (status === "active" && countSlots(row.sections) === 0) throw emptyMenu();
    await log(owner, `menu.${status === "active" ? "shown" : status === "draft" ? "hidden" : "archived"}`, id, {
      changes: [{ field: row.name.en, from: row.status, to: status }],
    });
  });
}

/** Adds the sample menu once. Its dishes must be seeded first; it holds no price at all. */
export async function seedMenus(ctx: BusinessContext): Promise<number> {
  await MenuTemplate.init();
  const { businessId } = ctx;
  return withTransaction(async () => {
    if (await MenuTemplate.exists({ businessId, slug: SEED_MENU.slug })) return 0;
    const dishes = new Map((await MenuItem.find({ businessId }, { slug: 1 }).lean()).map((d) => [d.slug, d._id]));
    const idOf = (slug: string) => {
      const id = dishes.get(slug);
      if (!id) throw new Error(`The sample menu needs the dish "${slug}"; run the food step first.`);
      return id;
    };
    await MenuTemplate.create([
      {
        businessId,
        slug: SEED_MENU.slug,
        name: SEED_MENU.name,
        status: "active",
        isSample: true,
        suggestedCateringType: "COMPLETE",
        suggestedGuests: SEED_MENU.guests,
        sections: SEED_MENU.sections.map((s) => ({
          key: s.key,
          title: s.title,
          slots: s.slots.map((slot, i) => ({
            key: `${s.key}-${i + 1}`,
            rule: slot.rule,
            options: slot.dishes.map((d) => ({ menuItemId: idOf(d), isDefault: slot.served.includes(d) })),
          })),
        })),
      },
    ]);
    return 1;
  });
}

// --- Customers' own menus (MB-06) ---

export type Customer = CustomerContext & { userId: Types.ObjectId };

const own = <T extends OwnDraftFields>(customer: CustomerContext, filter: object = {}) =>
  scopeFilter<T>(customer, { ...filter, customerId: customer.customerId } as QueryFilter<T>);

/**
 * Stores a draft of this customer: saved menus here, bookings and package copies in modules/events.
 * - A first save that is repeated because its answer got lost finds the record by `draftKey`.
 * - A later save must know the newest version, or come from the same open page (its own last answer got
 *   lost). Anything else means another device changed it: CONFLICT, and nothing is overwritten.
 * `only`: which records still are drafts. One that was sent meanwhile is never written to.
 */
export async function storeOwnDraft<T extends OwnDraftFields>(
  model: Model<T>,
  customer: Customer,
  input: Pick<DraftSaveInput, "id" | "draftKey" | "clientRev" | "version" | "editorId">,
  values: object,
  /** Fields that a later save never touches, such as the package copy. */
  onCreate: object = {},
  only: object = {},
): Promise<Pick<DraftSaved, "id" | "version" | "clientRev">> {
  const { draftKey, clientRev, editorId } = input;
  const done = (row: OwnDraftFields) => ({ id: row._id.toHexString(), version: row.version, clientRev });
  if (!input.id && !(await model.exists(own<T>(customer, { draftKey })))) {
    if ((await model.countDocuments(own<T>(customer, only))) >= limits.drafts.perCustomer) {
      throw new AppError("QUOTA_EXCEEDED", { messageKey: "builder.errors.tooMany", values: { max: limits.drafts.perCustomer } });
    }
    try {
      const row = new model({
        ...onCreate,
        ...values,
        draftKey,
        clientRev,
        editorId,
        customerId: customer.customerId,
        businessId: customer.businessId,
        createdBy: customer.userId,
      });
      await row.save();
      return done(row.toObject() as OwnDraftFields);
    } catch (error) {
      if ((error as { code?: unknown }).code !== 11000) throw error; // the same first save arrived twice at once
    }
  }
  const mine = own<T>(customer, { ...(input.id ? { _id: input.id } : { draftKey }), ...only });
  const newest = { $or: [{ version: input.version }, { editorId, clientRev: { $lte: clientRev } }] };
  const row = await model
    .findOneAndUpdate(
      { ...mine, ...newest } as QueryFilter<T>,
      { $set: { ...values, clientRev, editorId }, $inc: { version: 1 } } as object,
      { returnDocument: "after", runValidators: true },
    )
    .lean<T>();
  if (row) return done(row);
  throw (await model.exists(mine)) ? conflict() : notFound();
}

export async function saveOwnMenu(customer: Customer, input: DraftSaveInput): Promise<DraftSaved> {
  const { name, cateringType, guests, sections, templateId } = cleanDraft(input.draft);
  // Only what belongs to a menu: a date or an extra sent along is left out of its price as well.
  const draft = emptyDraft({ name, cateringType, guests, sections, templateId });
  await checkDishes(customer, sections);
  const { lastPrice, answer } = await priceOnServer(customer, draft, input.shown);
  const values = {
    name,
    cateringType,
    guestCount: guests,
    sections: storedSections(sections),
    sourceTemplateId: templateId ? new Types.ObjectId(templateId) : null,
    lastPrice,
  } satisfies Partial<SavedMenuDoc>;
  return { ...(await storeOwnDraft(SavedMenu, customer, input, values)), ...answer };
}

/** A change from outside the builder: a page that still has the draft open is told, instead of undoing it. */
export async function changeOwnDraft<T extends OwnDraftFields>(
  model: Model<T>,
  customer: Customer,
  id: string,
  set: object,
  only: object = {},
): Promise<void> {
  const change = { $set: { ...set, editorId: "" }, $inc: { version: 1 } } as object;
  if (!(await model.findOneAndUpdate(own<T>(customer, { _id: id, ...only }), change, { runValidators: true }))) throw notFound();
}

export const renameOwnMenu = (customer: Customer, id: string, name: string) =>
  changeOwnDraft(SavedMenu, customer, id, { name: cleanText(name) });

export async function duplicateOwnMenu(customer: Customer, id: string): Promise<string> {
  const row = await SavedMenu.findOne(own<SavedMenuDoc>(customer, { _id: id })).lean<SavedMenuDoc>();
  if (!row) throw notFound();
  const { name, cateringType, guestCount, sections, sourceTemplateId, lastPrice } = row;
  const copy = await storeOwnDraft(
    SavedMenu,
    customer,
    { id: "", draftKey: newRequestKey(), clientRev: 1, version: 0, editorId: newRequestKey() },
    { name: name && `${name} (2)`, cateringType, guestCount, sections, sourceTemplateId, lastPrice },
  );
  return copy.id;
}

/** Out of the customer's list, and its private links stop at once; kept in the archive like every record (§19.3). */
export async function deleteOwnMenu(customer: Customer, id: string): Promise<void> {
  await withTransaction(async () => {
    await changeOwnDraft(SavedMenu, customer, id, { archivedAt: new Date() });
    await forgetShareLinks(customer, "menu", [new Types.ObjectId(id)]);
  });
}

/** A private, view-only link to one of the customer's own menus (MB-07). */
export async function shareOwnMenu(customer: Customer, id: string, days: ShareDays): Promise<string> {
  if (!(await SavedMenu.exists(own<SavedMenuDoc>(customer, { _id: id })))) throw notFound();
  return (await createShareLink(customer, { kind: "menu", resourceId: new Types.ObjectId(id), days })).token;
}

/** When a customer's personal details are removed (SEC-12). Works inside the caller's transaction. */
export async function forgetMenus(ctx: BusinessContext, customerId: Types.ObjectId): Promise<void> {
  const rows = await SavedMenu.find({ businessId: ctx.businessId, customerId }, { _id: 1 }).lean();
  await forgetShareLinks(ctx, "menu", rows.map((r) => r._id));
  await SavedMenu.deleteMany({ businessId: ctx.businessId, customerId });
}
