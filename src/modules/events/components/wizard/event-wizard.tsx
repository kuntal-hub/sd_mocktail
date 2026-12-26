"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { GuestsField, TypeField } from "@/modules/menus/components/builder/basics";
import { BuilderProvider, type BuilderSetup, useBuilder } from "@/modules/menus/components/builder/builder-context";
import { BuilderBar, BuilderColumns, BuilderFacts, BuilderLoading, BuilderPage } from "@/modules/menus/components/builder/builder-frame";
import { UndoLine } from "@/modules/menus/components/builder/menu-editor";
import { EventFields, ExtrasEditor, NotesField, PlanCard, ThemePicker, useServiceName } from "@/modules/menus/components/builder/plan-parts";
import { PricePanel } from "@/modules/menus/components/builder/price-panel";
import { Notices, SaveControl } from "@/modules/menus/components/builder/save-control";
import { saveEventPlanAction } from "../../actions";
import type { Missing } from "../../ready";
import { servicesIn, type StepKey, stepNumber } from "../../wizard";
import { BudgetFields } from "../budget-fields";
import { BudgetMeter } from "../budget-meter";
import { DayNotice, PlaceFields, SettingFields, TimeFields } from "../event-fields";
import { FoodEditor, type MenuStarts } from "../food-editor";
import { type Contact, SendPlan } from "../send-plan";
import { ServiceChecklist } from "../service-checklist";
import { CategoryCards } from "./category-cards";
import { PlanOverview } from "./plan-overview";
import { PlanSummary } from "./plan-summary";
import { basicsMissing, StepNav, useSteps } from "./step-nav";

interface Props extends MenuStarts {
  setup: BuilderSetup;
  contact: Contact | null;
}

/** "Build My Own Event" (BME-01 to BME-07): ten steps, one draft, one estimate that is always up to date. */
export function EventWizard({ setup, ...rest }: Props) {
  const t = useTranslations("builder");
  return (
    <BuilderProvider setup={setup} save={saveEventPlanAction} loading={<BuilderLoading label={t("loading")} />}>
      <Screen {...rest} />
    </BuilderProvider>
  );
}

/** Where the person can put right what a request still needs. */
const FIX: Record<Missing, StepKey> = {
  eventType: "details",
  guests: "details",
  place: "details",
  date: "details",
  times: "details",
  services: "services",
  choices: "summary",
};

function Screen({ contact, ...starts }: Omit<Props, "setup">) {
  const t = useTranslations("event");
  const { setup, draft, state } = useBuilder();
  const nav = useSteps();
  const { step, next, previous, go } = nav;
  const serviceName = useServiceName();
  const [tried, setTried] = React.useState(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const shown = React.useRef(step);
  // A new step starts at its heading, for the eye and for a screen reader; the first one leaves the page alone.
  React.useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "start" });
  }, [step]);

  const forward = () => {
    if (step === "details" && basicsMissing(draft)) {
      setTried(true);
      return;
    }
    if (next) go(next);
  };
  const withPrice = stepNumber(step) >= 3;
  const guest = setup.viewer === "guest" || state.status === "signedOut";
  const continueButton = next ? <Button onClick={forward}>{t("continue")}</Button> : null;
  const content = (toDishes: () => void) => (
    <>
      <StepContent step={step} go={go} contact={contact} tried={tried} toDishes={toDishes} {...starts} />
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        {previous ? (
          <Button variant="secondary" onClick={() => go(previous)}>
            {t("previous")}
          </Button>
        ) : (
          <span />
        )}
        {/* On a phone it stands in the bar with the price. */}
        <div className={withPrice ? "max-md:hidden" : undefined}>{continueButton}</div>
      </div>
    </>
  );

  return (
    <BuilderPage>
      <BuilderBar
        title={t("unnamed")}
        nameLabel={t("name")}
        back={setup.viewer === "customer" ? "/account" : "/"}
        actions={
          guest ? (
            <div className={withPrice ? "md:hidden" : undefined}>
              <SaveControl />
            </div>
          ) : null
        }
      />
      <Notices />
      <StepNav {...nav} />
      <div className="scroll-mt-4">
        <h2 ref={heading} tabIndex={-1} className="font-display text-h2 text-forest outline-none">
          {t(`steps.names.${step}`)}
        </h2>
        <p className="mt-1 max-w-measure text-charcoal-muted">{t(`steps.help.${step}`)}</p>
      </div>
      {withPrice ? (
        <BuilderColumns
          key={step === "catering" ? "food" : "plan"}
          showDishes={step === "catering"}
          price={
            <PricePanel
              action={
                <>
                  <div className="md:hidden">{continueButton}</div>
                  <SaveControl className="max-md:hidden" />
                </>
              }
            >
              {/* The cost step shows it already, larger. */}
              {step === "summary" ? null : <BudgetMeter />}
            </PricePanel>
          }
        >
          {content}
        </BuilderColumns>
      ) : (
        <div className="flex max-w-5xl flex-col gap-4">{content(() => undefined)}</div>
      )}
      <UndoLine className="bottom-24 md:bottom-4 md:max-w-md" serviceName={serviceName} />
    </BuilderPage>
  );
}

function StepContent({
  step,
  go,
  contact,
  tried,
  toDishes,
  ...starts
}: { step: StepKey; go: (step: StepKey) => void; tried: boolean; toDishes: () => void } & Omit<Props, "setup">) {
  const t = useTranslations("event");
  const { draft } = useBuilder();
  switch (step) {
    case "details":
      return (
        <>
          <BuilderFacts>
            <EventFields error={tried && !draft.eventTypeId ? t("details.needEventType") : undefined} />
            <GuestsField error={tried && draft.guests <= 0 ? t("details.needGuests") : undefined} />
            <TimeFields />
            <PlaceFields />
            <SettingFields />
          </BuilderFacts>
          <DayNotice />
          <NotesField />
        </>
      );
    case "budget":
      return (
        <PlanCard id="budget" title={t("budget.title")} help={t("budget.help")}>
          <BudgetFields />
        </PlanCard>
      );
    case "services":
      return <CategoryCards />;
    case "catering":
      return (
        <>
          <BuilderFacts>
            <TypeField />
            <GuestsField />
          </BuilderFacts>
          <FoodEditor {...starts} toDishes={toDishes} />
          <ExtrasEditor />
        </>
      );
    case "decoration":
      return (
        <>
          <ThemePicker />
          <Checklists step="decoration" />
        </>
      );
    case "other":
      return <Checklists step="other" />;
    case "extras":
      return <Checklists step="extras" />;
    case "summary":
      return <PlanSummary go={go} />;
    case "preview":
      return <PlanOverview go={go} />;
    case "send":
      return (
        <PlanCard id="send" title={t("send.title")} help={t("send.help")}>
          <SendPlan contact={contact} onMissing={(what) => go(FIX[what])} />
        </PlanCard>
      );
  }
}

function Checklists({ step }: { step: "decoration" | "other" | "extras" }) {
  const { draft, setup } = useBuilder();
  const { categories, services } = setup.choices!;
  return servicesIn(step, draft, categories, services).map((group) => <ServiceChecklist key={group.categoryId} {...group} />);
}
