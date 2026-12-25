"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { PublicMenuTemplate } from "@/modules/menus/queries";
import { GuestsField, TypeField } from "@/modules/menus/components/builder/basics";
import { BuilderProvider, type BuilderSetup, useBuilder } from "@/modules/menus/components/builder/builder-context";
import { BuilderBar, BuilderColumns, BuilderLoading, BuilderPage } from "@/modules/menus/components/builder/builder-frame";
import { EmptyMenu } from "@/modules/menus/components/builder/menu-builder";
import { MenuEditor, UndoLine } from "@/modules/menus/components/builder/menu-editor";
import { MenuPreview } from "@/modules/menus/components/builder/menu-preview";
import { EventFields, ExtrasEditor, NotesField } from "@/modules/menus/components/builder/plan-parts";
import { PricePanel } from "@/modules/menus/components/builder/price-panel";
import { Notices } from "@/modules/menus/components/builder/save-control";
import { StartMenu, type StartSaved } from "@/modules/menus/components/builder/start-menu";
import { saveCateringDraftAction } from "../actions";

interface Props {
  setup: BuilderSetup;
  templates: PublicMenuTemplate[];
  saved: StartSaved[];
}

/** Catering on its own (PKG-02): type, guests, menu and extras, kept as a draft until it is sent (Phase 6). */
export function CateringBuilder({ setup, ...starts }: Props) {
  const t = useTranslations("builder");
  return (
    <BuilderProvider setup={setup} save={saveCateringDraftAction} loading={<BuilderLoading label={t("loading")} />}>
      <Screen {...starts} />
    </BuilderProvider>
  );
}

function Screen(starts: Omit<Props, "setup">) {
  const t = useTranslations("builder");
  const { setup, draft } = useBuilder();
  const hasMenu = draft.sections.length > 0;
  return (
    <BuilderPage>
      <BuilderBar
        title={t("catering.unnamed")}
        nameLabel={t("catering.name")}
        back={setup.viewer === "customer" ? "/account/menus" : "/"}
        actions={hasMenu ? <MenuPreview /> : null}
      />
      <Notices />
      <div className="grid gap-4 rounded-panel border border-line bg-white p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        <TypeField />
        <GuestsField />
        <EventFields />
      </div>
      <BuilderColumns price={<PricePanel />}>
        {(toDishes) => (
          <>
            <div className="rounded-panel border border-line bg-white p-4 sm:p-5">
              <MenuEditor
                actions={
                  hasMenu ? (
                    <StartMenu
                      {...starts}
                      trigger={
                        <Button variant="secondary" size="sm" className="self-start">
                          {t("start.button")}
                        </Button>
                      }
                    />
                  ) : null
                }
                empty={<EmptyMenu {...starts} toDishes={toDishes} />}
              />
            </div>
            <ExtrasEditor />
            <NotesField />
          </>
        )}
      </BuilderColumns>
      <UndoLine className="bottom-24 md:bottom-4 md:max-w-md" />
    </BuilderPage>
  );
}
