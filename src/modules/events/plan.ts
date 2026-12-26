import { Types } from "mongoose";
import type { LocalDate, LocalTime } from "@/core/dates";
import { emptyDraft, NO_BUDGET, type PlanDraft } from "@/modules/menus/draft";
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
      startTime: (draft.startTime || null) as LocalTime | null,
      endTime: (draft.endTime || null) as LocalTime | null,
      venue: draft.venue,
      place: draft.place,
      setting: draft.setting,
      diet: draft.diet,
    },
    budget: draft.budget,
    allocations: draft.allocations.map((a) => ({ categoryId: new Types.ObjectId(a.categoryId), paise: a.paise })),
    wizardStep: draft.step,
    selection: {
      catering: draft.catering,
      categoryIds: draft.categoryIds.map((id) => new Types.ObjectId(id)),
      optionalIds: draft.optionalIds.map((id) => new Types.ObjectId(id)),
      cateringType: draft.cateringType,
      menu: { sections: storedSections(draft.sections) },
      components: draft.components,
      services: draft.services.map((s) => ({ serviceId: new Types.ObjectId(s.serviceId), ruleId: oid(s.ruleId), qty: s.qty })),
      decoration: { themeId: oid(draft.themeId) },
    },
  }) satisfies Partial<EventPlanDoc>;

/** Plans saved before the event builder have none of its fields. */
type Stored = Pick<EventPlanDoc, "title" | "details" | "selection"> & Partial<Pick<EventPlanDoc, "budget" | "allocations" | "wizardStep">>;

export const planOf = ({ title, details, selection, budget, allocations, wizardStep }: Stored): PlanDraft =>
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
    catering: selection.catering ?? "required",
    categoryIds: (selection.categoryIds ?? []).map((id) => id.toHexString()),
    optionalIds: (selection.optionalIds ?? []).map((id) => id.toHexString()),
    startTime: details.startTime ?? "",
    endTime: details.endTime ?? "",
    venue: details.venue ?? "",
    place: details.place ?? "",
    setting: details.setting ?? "",
    diet: details.diet ?? "",
    budget: budget ? { mode: budget.mode, minPaise: budget.minPaise ?? null, maxPaise: budget.maxPaise ?? null, strict: budget.strict } : NO_BUDGET,
    allocations: (allocations ?? []).map((a) => ({ categoryId: a.categoryId.toHexString(), paise: a.paise })),
    step: wizardStep ?? 1,
  });
