"use client";

import { useTranslations } from "next-intl";
import { GuestsField, TypeField } from "@/modules/menus/components/builder/basics";
import { BuilderProvider, type BuilderSetup, useBuilder } from "@/modules/menus/components/builder/builder-context";
import { BuilderBar, BuilderColumns, BuilderFacts, BuilderLoading, BuilderPage } from "@/modules/menus/components/builder/builder-frame";
import { UndoLine } from "@/modules/menus/components/builder/menu-editor";
import { MenuPreview } from "@/modules/menus/components/builder/menu-preview";
import { EventFields, ExtrasEditor, NotesField } from "@/modules/menus/components/builder/plan-parts";
import { PricePanel } from "@/modules/menus/components/builder/price-panel";
import { Notices } from "@/modules/menus/components/builder/save-control";
import { saveCateringDraftAction } from "../actions";
import { DayNotice, PlaceFields, TimeFields } from "./event-fields";
import { FoodEditor, type MenuStarts } from "./food-editor";
import { type Contact, SendCard } from "./send-plan";

interface Props extends MenuStarts {
  setup: BuilderSetup;
  contact: Contact | null;
}

/** Catering on its own (PKG-02): type, guests, menu and extras, kept as a draft until it is sent. */
export function CateringBuilder({ setup, ...starts }: Props) {
  const t = useTranslations("builder");
  return (
    <BuilderProvider setup={setup} save={saveCateringDraftAction} loading={<BuilderLoading label={t("loading")} />}>
      <Screen {...starts} />
    </BuilderProvider>
  );
}

function Screen({ contact, ...starts }: Omit<Props, "setup">) {
  const t = useTranslations("builder");
  const { setup, draft } = useBuilder();
  return (
    <BuilderPage>
      <BuilderBar
        title={t("catering.unnamed")}
        nameLabel={t("catering.name")}
        back={setup.viewer === "customer" ? "/account/menus" : "/"}
        actions={draft.sections.length > 0 ? <MenuPreview /> : null}
      />
      <Notices />
      <BuilderFacts>
        <TypeField />
        <GuestsField />
        <EventFields />
        <TimeFields />
        <PlaceFields />
      </BuilderFacts>
      <DayNotice />
      <BuilderColumns price={<PricePanel />}>
        {(toDishes) => (
          <>
            <FoodEditor {...starts} toDishes={toDishes} />
            <ExtrasEditor />
            <NotesField />
            <SendCard contact={contact} />
          </>
        )}
      </BuilderColumns>
      <UndoLine className="bottom-24 md:bottom-4 md:max-w-md" />
    </BuilderPage>
  );
}
