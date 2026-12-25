import { Types } from "mongoose";
import type { FieldChange } from "@/core/audit";
import { AppError, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { MenuItem } from "@/modules/food/model";
import { l10n, type OwnerContext, pick } from "@/modules/pricing/service";
import { freeSlug } from "@/modules/pricing/slug";
import { recordAudit } from "@/modules/system/service";
import type { MenuStatus } from "./constants";
import { MenuTemplate, type MenuTemplateDoc } from "./model";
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
    sections: input.sections.map((s) => ({
      key: s.key,
      title: l10n(s.titleEn, s.titleBn),
      slots: s.slots.map((slot) => ({
        key: slot.key,
        rule: slot.rule,
        note: l10n(slot.noteEn, slot.noteBn),
        options: slot.options.map((o) => ({ menuItemId: new Types.ObjectId(o.menuItemId), isDefault: o.isDefault })),
      })),
    })),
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
async function dishNames(owner: OwnerContext, sections: Sections, old = false): Promise<Map<string, string>> {
  const ids = new Set(sections.flatMap((s) => s.slots.flatMap((slot) => slot.options.map((o) => o.menuItemId.toHexString()))));
  const rows = await MenuItem.find({ businessId: owner.businessId, _id: { $in: [...ids] } }, { nameEn: 1 }).lean();
  if (!old && rows.length !== ids.size) throw notFound();
  return new Map(rows.map((r) => [r._id.toHexString(), r.nameEn]));
}

const asText = (sections: Sections, names: Map<string, string>): string[] =>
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
