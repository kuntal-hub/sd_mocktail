import { Types } from "mongoose";
import type * as React from "react";
import { PanelSection } from "@/components/panel/section";
import type { EventBudget } from "@/core/event-budget";
import { formatTime } from "@/core/dates";
import { formatINR } from "@/core/money";
import type { BusinessContext } from "@/lib/db/scoped";
import { COMPONENT_NAMES, TYPE_NAMES } from "@/modules/catering/names";
import { MenuText } from "@/modules/menus/components/menu-text";
import { getRequestedPlan } from "../../queries";

const SETTINGS = { indoor: "Indoors", outdoor: "Outdoors", both: "Indoors and outdoors" } as const;
const DIETS = { veg: "Vegetarian", nonveg: "Non-vegetarian", both: "Vegetarian and non-vegetarian" } as const;

function budgetText({ mode, minPaise, maxPaise, strict }: EventBudget): string | null {
  if (mode === "" || maxPaise === null) return null;
  const amount = formatINR(maxPaise);
  const text = mode === "per_person" ? `${amount} for each guest` : mode === "range" && minPaise !== null ? `${formatINR(minPaise)} to ${amount}` : amount;
  return strict ? `${text}, not more` : text;
}

/** What a customer put together in one of the builders, with the estimate they saw (BME-06). The first quotation starts from it. */
export async function RequestedPlanSection({ ctx, enquiryId }: { ctx: BusinessContext; enquiryId: string }) {
  const plan = await getRequestedPlan(ctx, new Types.ObjectId(enquiryId));
  if (!plan) return null;
  const { catering, price } = plan;
  const budget = plan.budget && budgetText(plan.budget);
  return (
    <PanelSection title="Their plan" description="The estimate is what the customer saw when they sent it.">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-[10rem_1fr]">
        <Row name="Estimate">
          {price.totalPaise === null || price.status === "ON_REQUEST" ? "Price on Request" : `${formatINR(price.totalPaise)}${price.status === "PARTIAL" ? ", and some parts on request" : ""}`}
        </Row>
        {budget ? <Row name="Budget">{budget}</Row> : null}
        {plan.startTime && plan.endTime ? <Row name="Time">{`${formatTime(plan.startTime, "en")} to ${formatTime(plan.endTime, "en")}`}</Row> : null}
        {plan.zone ? <Row name="Area">{plan.zone.en}</Row> : null}
        {plan.setting ? <Row name="Setting">{SETTINGS[plan.setting]}</Row> : null}
        {plan.diet ? <Row name="Food for guests">{DIETS[plan.diet]}</Row> : null}
        {plan.package ? <Row name="From the package">{plan.package.name.en}</Row> : null}
        {plan.services.length > 0 ? (
          <Row name="Chosen">{plan.services.map((s) => [s.name.en, s.variant?.en, s.qty !== null && s.qty > 1 ? `× ${s.qty}` : null].filter(Boolean).join(", ")).join("\n")}</Row>
        ) : null}
        {plan.undecided.length > 0 ? <Row name="Wanted, still open">{plan.undecided.map((x) => x.en).join(", ")}</Row> : null}
        {catering ? <Row name="Catering">{[TYPE_NAMES[catering.type], ...catering.components.map((c) => COMPONENT_NAMES[c.key])].join("\n")}</Row> : null}
      </dl>
      {catering && catering.menu.length > 0 ? (
        <MenuText or="or" className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2" sections={catering.menu.map((s) => ({ title: s.title.en, places: s.places.map((p) => p.map((d) => d.en)) }))} />
      ) : null}
    </PanelSection>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-charcoal-muted max-sm:-mb-3">{name}</dt>
      <dd className="whitespace-pre-line wrap-anywhere">{children}</dd>
    </div>
  );
}