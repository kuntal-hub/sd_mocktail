"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { EmptyMenu } from "@/modules/menus/components/builder/menu-builder";
import { MenuEditor } from "@/modules/menus/components/builder/menu-editor";
import { StartMenu, type StartSaved } from "@/modules/menus/components/builder/start-menu";
import type { PublicMenuTemplate } from "@/modules/menus/queries";

export interface MenuStarts {
  templates: PublicMenuTemplate[];
  saved: StartSaved[];
}

/** The menu of a booking or an event, with the ready menus to start from. */
export function FoodEditor({ toDishes, ...starts }: MenuStarts & { toDishes: () => void }) {
  const t = useTranslations("builder.start");
  const { draft } = useBuilder();
  return (
    <div className="rounded-panel border border-line bg-white p-4 sm:p-5">
      <MenuEditor
        actions={
          draft.sections.length > 0 ? (
            <StartMenu
              {...starts}
              trigger={
                <Button variant="secondary" size="sm" className="self-start">
                  {t("button")}
                </Button>
              }
            />
          ) : null
        }
        empty={<EmptyMenu {...starts} toDishes={toDishes} />}
      />
    </div>
  );
}
