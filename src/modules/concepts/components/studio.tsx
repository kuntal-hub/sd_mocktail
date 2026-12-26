"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import type { StudioChoices } from "../queries";
import type { ConceptValues } from "../schema";
import { IdeaForm } from "./idea-form";
import { LookEditor } from "./look-editor";
import { LookPlanner } from "./look-planner";

/**
 * A new look (§14.1): from an idea, where one can be asked for, or from the planner. Both end in the
 * same editor, so keeping it and using it work the same way (AI-06).
 */
export function Studio({ choices, assisted, themeId }: { choices: StudioChoices; assisted: boolean; themeId: string }) {
  const t = useTranslations("studio");
  const [way, setWay] = React.useState<"idea" | "planner">(assisted ? "idea" : "planner");
  const [instead, setInstead] = React.useState<"limit" | "failed" | null>(null);
  const [look, setLook] = React.useState<ConceptValues | null>(null);
  const top = React.useRef<HTMLDivElement>(null);
  const show = (next: ConceptValues | null) => {
    setLook(next);
    setInstead(null);
    top.current?.focus();
  };
  return (
    <div ref={top} tabIndex={-1} className="scroll-mt-4 outline-none">
      {look ? (
        <>
          <LookEditor look={look} choices={choices} />
          <Button variant="quiet" className="mt-4" onClick={() => show(null)}>
            {t("look.again")}
          </Button>
        </>
      ) : way === "idea" ? (
        <PanelSection title={t("idea.title")} description={t("idea.lead")}>
          <IdeaForm
            choices={choices}
            themeId={themeId}
            onIdea={show}
            onInstead={(reason) => {
              setInstead(reason);
              setWay("planner");
              top.current?.focus();
            }}
          />
          <Button variant="quiet" className="mt-4 -ml-4" onClick={() => setWay("planner")}>
            {t("idea.self")}
          </Button>
        </PanelSection>
      ) : (
        <PanelSection title={t("planner.title")} description={t("planner.lead")}>
          {instead ? <FormMessage className="mb-6">{t(`instead.${instead}`)}</FormMessage> : null}
          <LookPlanner choices={choices} themeId={themeId} onReady={show} />
        </PanelSection>
      )}
    </div>
  );
}
