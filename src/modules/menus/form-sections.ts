import { Types } from "mongoose";
import { l10n } from "@/modules/pricing/service";
import type { MenuSection } from "./model";
import type { MenuTemplateForm, MenuTemplateInput } from "./schema";

/* The owner's menu fields to and from what is stored: ready menus and packages use the same ones. */

export const sectionsFromForm = (sections: MenuTemplateInput["sections"]): MenuSection[] =>
  sections.map((s) => ({
    key: s.key,
    title: l10n(s.titleEn, s.titleBn),
    slots: s.slots.map((slot) => ({
      key: slot.key,
      rule: slot.rule,
      note: l10n(slot.noteEn, slot.noteBn),
      options: slot.options.map((o) => ({ menuItemId: new Types.ObjectId(o.menuItemId), isDefault: o.isDefault })),
    })),
  }));

export const sectionsToForm = (sections: readonly MenuSection[]): MenuTemplateForm["sections"] =>
  sections.map((s) => ({
    key: s.key,
    titleEn: s.title.en,
    titleBn: s.title.bn ?? "",
    slots: s.slots.map((slot) => ({
      key: slot.key,
      rule: slot.rule,
      noteEn: slot.note?.en ?? "",
      noteBn: slot.note?.bn ?? "",
      options: slot.options.map((o) => ({ menuItemId: o.menuItemId.toHexString(), isDefault: o.isDefault })),
    })),
  }));
