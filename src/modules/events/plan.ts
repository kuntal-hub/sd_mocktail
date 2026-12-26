import { Types } from "mongoose";
import type { LocalDate } from "@/core/dates";
import { emptyDraft, type PlanDraft } from "@/modules/menus/draft";
import { draftSections, storedSections } from "@/modules/menus/draft-server";
import type { EventPlanDoc } from "./model";

/* A draft in the browser and the event it is stored as. */

const oid = (id: string) => (id ? new Types.ObjectId(id) : null);
const text = (id: Types.ObjectId | null) => id?.toHexString() ?? "";

export const planFields = (draft: PlanDraft) =>
  ({
    title: draft.name,
    details: {
      eventTypeId: oid(draft.eventTypeId),
      eventDate: (draft.eventDate || null) as LocalDate | null,
      zoneId: oid(draft.zoneId),
      guestCount: draft.guests,
      specialRequirements: draft.notes,
    },
    selection: {
      cateringType: draft.cateringType,
      menu: { sections: storedSections(draft.sections) },
      components: draft.components,
      services: draft.services.map((s) => ({ serviceId: new Types.ObjectId(s.serviceId), ruleId: oid(s.ruleId), qty: s.qty })),
      decoration: { themeId: oid(draft.themeId) },
    },
  }) satisfies Partial<EventPlanDoc>;

export const planOf = ({ title, details, selection }: EventPlanDoc): PlanDraft =>
  emptyDraft({
    name: title,
    eventTypeId: text(details.eventTypeId),
    eventDate: details.eventDate ?? "",
    zoneId: text(details.zoneId),
    guests: details.guestCount,
    notes: details.specialRequirements,
    cateringType: selection.cateringType,
    sections: draftSections(selection.menu.sections),
    components: selection.components.map((c) => ({ key: c.key, qty: c.qty ?? null })),
    services: selection.services.map((s) => ({ serviceId: s.serviceId.toHexString(), ruleId: text(s.ruleId), qty: s.qty ?? null })),
    themeId: text(selection.decoration.themeId),
  });
