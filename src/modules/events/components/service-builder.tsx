"use client";

import { useLocale, useTranslations } from "next-intl";
import { GuestsField } from "@/modules/menus/components/builder/basics";
import { BuilderProvider, type BuilderSetup, useBuilder } from "@/modules/menus/components/builder/builder-context";
import { BuilderBar, BuilderColumns, BuilderFacts, BuilderLoading, BuilderPage } from "@/modules/menus/components/builder/builder-frame";
import { UndoLine } from "@/modules/menus/components/builder/menu-editor";
import { EventFields, NotesField, ThemePicker, useServiceName } from "@/modules/menus/components/builder/plan-parts";
import { PricePanel } from "@/modules/menus/components/builder/price-panel";
import { Notices } from "@/modules/menus/components/builder/save-control";
import { saveServicePlanAction } from "../actions";
import { partOf } from "../wizard";
import { useUndecided } from "./budget-meter";
import { DayNotice, PlaceFields, TimeFields } from "./event-fields";
import { type Contact, SendCard } from "./send-plan";
import { GoneServices, ServiceChecklist } from "./service-checklist";

interface Props {
  setup: BuilderSetup;
  contact: Contact | null;
}

/** One kind of service on its own (BME-07): only decoration, only photography and so on. */
export function ServiceBuilder({ setup, contact }: Props) {
  const t = useTranslations("builder");
  return (
    <BuilderProvider setup={setup} save={saveServicePlanAction} loading={<BuilderLoading label={t("loading")} />}>
      <Screen contact={contact} />
    </BuilderProvider>
  );
}

function Screen({ contact }: Pick<Props, "contact">) {
  const t = useTranslations("event");
  const locale = useLocale() as "en" | "bn";
  const { setup, draft } = useBuilder();
  const serviceName = useServiceName();
  const open = useUndecided();
  const { categories, services } = setup.choices!;
  const category = categories.find((c) => draft.categoryIds.includes(c.id));
  return (
    <BuilderPage>
      <BuilderBar
        title={category?.name[locale] ?? t("unnamed")}
        nameLabel={t("service.name")}
        back={setup.viewer === "customer" ? "/account" : "/"}
      />
      <Notices />
      <BuilderFacts>
        <EventFields />
        <GuestsField />
        <TimeFields />
        <PlaceFields />
      </BuilderFacts>
      <DayNotice />
      <BuilderColumns
        showDishes={false}
        price={<PricePanel>{open.length > 0 ? <p className="text-small text-charcoal-muted">{t("meter.notIncluded", { names: open.join(", ") })}</p> : null}</PricePanel>}
      >
        {() => (
          <>
            <GoneServices />
            {category ? <ServiceChecklist categoryId={category.id} services={services.filter((s) => s.categoryId === category.id)} /> : null}
            {category && partOf(category) === "decoration" ? <ThemePicker /> : null}
            <NotesField />
            <SendCard contact={contact} />
          </>
        )}
      </BuilderColumns>
      <UndoLine className="bottom-24 md:bottom-4 md:max-w-md" serviceName={serviceName} />
    </BuilderPage>
  );
}
