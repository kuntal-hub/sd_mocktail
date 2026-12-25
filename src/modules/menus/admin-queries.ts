import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { price, type PriceResult } from "@/core/pricing";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { getPricingConfig } from "@/modules/pricing/queries";
import { countText } from "@/modules/pricing/rule-input";
import type { MenuStatus } from "./constants";
import { MenuTemplate } from "./model";
import type { MenuTemplateForm } from "./schema";
import { toSelectedSlots } from "./selection";

export interface MenuTemplateRow {
  id: string;
  name: string;
  status: MenuStatus;
  featured: boolean;
  isSample: boolean;
  places: number;
  guests: number | null;
}

export async function listMenuTemplates(owner: BusinessContext, status: MenuStatus | null): Promise<MenuTemplateRow[]> {
  await connectDb();
  const rows = await scoped(MenuTemplate, owner, { includeArchived: status === "archived" })
    .find(status ? { status } : {})
    .sort({ featured: -1, "name.en": 1 });
  return rows.map((r) => ({
    id: r._id.toHexString(),
    name: r.name.en,
    status: r.status,
    featured: r.featured,
    isSample: r.isSample,
    places: r.sections.reduce((n, s) => n + s.slots.length, 0),
    guests: r.suggestedGuests,
  }));
}

export interface MenuTemplateRecord {
  form: MenuTemplateForm;
  status: MenuStatus;
  /** What this menu costs a customer today with its suggested type and guests; null when those are not set. */
  estimate: PriceResult | null;
}

export async function getMenuTemplateRecord(owner: BusinessContext, id: string): Promise<MenuTemplateRecord | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDb();
  const row = await scoped(MenuTemplate, owner, { includeArchived: true }).findById(id);
  if (!row) return null;
  const { suggestedCateringType: type, suggestedGuests: guests } = row;
  const estimate =
    type && guests
      ? price(await getPricingConfig(owner), {
          guests,
          today: toLocalDate(),
          catering: { type, guests, menu: toSelectedSlots(row.sections) },
        })
      : null;
  return {
    status: row.status,
    estimate,
    form: {
      id,
      version: row.version,
      nameEn: row.name.en,
      nameBn: row.name.bn ?? "",
      descriptionEn: row.description.en ?? "",
      descriptionBn: row.description.bn ?? "",
      suggestedCateringType: type ?? "",
      suggestedGuests: countText(guests),
      featured: row.featured,
      sections: row.sections.map((s) => ({
        key: s.key,
        titleEn: s.title.en,
        titleBn: s.title.bn ?? "",
        slots: s.slots.map((slot) => ({
          key: slot.key,
          rule: slot.rule,
          noteEn: slot.note.en ?? "",
          noteBn: slot.note.bn ?? "",
          options: slot.options.map((o) => ({ menuItemId: o.menuItemId.toHexString(), isDefault: o.isDefault })),
        })),
      })),
    },
  };
}
