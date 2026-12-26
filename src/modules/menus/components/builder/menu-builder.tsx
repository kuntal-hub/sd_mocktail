"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import type { Result } from "@/core/result";
import type { DraftSaved, DraftSaveInput } from "../../draft";
import type { PublicMenuTemplate } from "../../queries";
import { GuestsField, TypeField } from "./basics";
import { BuilderProvider, type BuilderSetup, useBuilder } from "./builder-context";
import { BuilderBar, BuilderColumns, BuilderLoading, BuilderPage } from "./builder-frame";
import { MenuEditor, UndoLine } from "./menu-editor";
import { MenuPreview } from "./menu-preview";
import { PricePanel } from "./price-panel";
import { Notices } from "./save-control";
import { StartChoices, StartMenu, type StartSaved } from "./start-menu";

interface Props {
  setup: BuilderSetup;
  templates: PublicMenuTemplate[];
  saved: StartSaved[];
  save: (input: DraftSaveInput) => Promise<Result<DraftSaved>>;
}

/** The customer's menu builder (§8.4). */
export function MenuBuilder({ setup, templates, saved, save }: Props) {
  const t = useTranslations("builder");
  return (
    <BuilderProvider setup={setup} save={save} loading={<BuilderLoading label={t("loading")} />}>
      <Screen templates={templates} saved={saved} />
    </BuilderProvider>
  );
}

function Screen({ templates, saved }: Pick<Props, "templates" | "saved">) {
  const t = useTranslations("builder");
  const { setup, draft } = useBuilder();
  return (
    <BuilderPage>
      <BuilderBar
        title={t("menu.unnamed")}
        nameLabel={t("menu.name")}
        back={setup.viewer === "customer" ? "/account/menus" : "/"}
        actions={draft.sections.length > 0 ? <MenuPreview /> : null}
      />
      <Notices />
      <div className="grid gap-4 rounded-panel border border-line bg-white p-4 sm:grid-cols-2 sm:p-5">
        <GuestsField />
        <TypeField />
      </div>
      <BuilderColumns price={<PricePanel />}>
        {(toDishes) => (
          <div className="rounded-panel border border-line bg-white p-4 sm:p-5">
            <MenuEditor
              actions={
                draft.sections.length > 0 ? (
                  <StartMenu
                    templates={templates}
                    saved={saved}
                    trigger={
                      <Button variant="secondary" size="sm" className="self-start">
                        {t("start.button")}
                      </Button>
                    }
                  />
                ) : null
              }
              empty={<EmptyMenu templates={templates} saved={saved} toDishes={toDishes} />}
            />
          </div>
        )}
      </BuilderColumns>
      <UndoLine className="bottom-24 md:bottom-4 md:max-w-md" />
    </BuilderPage>
  );
}

export function EmptyMenu({ templates, saved, toDishes }: Pick<Props, "templates" | "saved"> & { toDishes: () => void }) {
  const t = useTranslations("builder");
  return (
    <div className="flex flex-col gap-6">
      <EmptyState
        title={t("editor.emptyTitle")}
        description={t("editor.emptyBody")}
        action={
          <Button onClick={toDishes} className="xl:hidden">
            {t("editor.browse")}
          </Button>
        }
      />
      <StartChoices templates={templates} saved={saved} />
    </div>
  );
}
