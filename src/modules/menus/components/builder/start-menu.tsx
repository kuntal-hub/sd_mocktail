"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { PlanDraft } from "../../draft";
import { countPlaces, withoutDishes } from "../../edit";
import type { PublicMenuTemplate } from "../../queries";
import { useBuilder } from "./builder-context";

/** A saved menu, small enough to choose from. Its content is fetched when it is picked. */
export interface StartSaved {
  id: string;
  name: string;
  dishes: number;
  sections: PlanDraft["sections"];
}

/** Starting points (MB-04). Taking one can be undone, so nobody loses a menu by looking around. */
export function StartMenu({ templates, saved, trigger }: { templates: PublicMenuTemplate[]; saved: StartSaved[]; trigger: React.ReactNode }) {
  const t = useTranslations("builder.start");
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("body")}</DialogDescription>
        </DialogHeader>
        <StartChoices templates={templates} saved={saved} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function StartChoices({ templates, saved, onDone }: { templates: PublicMenuTemplate[]; saved: StartSaved[]; onDone?: () => void }) {
  const t = useTranslations("builder.start");
  const list = useTranslations("builder");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, setup, config } = useBuilder();
  const take = (part: Partial<PlanDraft>) => {
    const had = countPlaces(draft.sections) > 0;
    edit(() => part, had ? { kind: "replaced" } : undefined);
    onDone?.();
  };
  const here = new Set(setup.dishes.dishes.map((d) => d.id));
  const available = (sections: PlanDraft["sections"]) => {
    const gone = sections.flatMap((s) => s.slots.flatMap((x) => x.options.map((o) => o.menuItemId))).filter((id) => !here.has(id));
    return withoutDishes(sections, new Set(gone));
  };
  const fromTemplate = (m: PublicMenuTemplate) =>
    take({
      sections: available(m.sections),
      templateId: m.id,
      // Suggestions fill only what the person has not said yet.
      guests: draft.guests || (m.suggestedGuests ?? 0),
      ...(countPlaces(draft.sections) === 0 && m.suggestedCateringType && config.catering.types[m.suggestedCateringType].enabled
        ? { cateringType: m.suggestedCateringType }
        : {}),
      // A menu is called after its template; a whole event is more than its menu.
      name: setup.kind === "event" ? draft.name : draft.name || m.name[locale],
    });
  const choice = (key: string, name: string, facts: React.ReactNode, use: () => void) => (
    <li key={key} className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="font-medium">{name}</p>
        <div className="flex flex-wrap items-center gap-2 text-small text-charcoal-muted">{facts}</div>
      </div>
      <Button variant="secondary" size="sm" onClick={use} aria-label={`${t("use")}: ${name}`}>
        {t("use")}
      </Button>
    </li>
  );
  return (
    <div className="flex flex-col gap-5 text-left">
      <section>
        <h3 className="font-display text-h4 text-forest">{t("ready")}</h3>
        {templates.length === 0 ? (
          <p className="py-3 text-charcoal-muted">{t("none")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {templates.map((m) =>
              choice(
                m.id,
                m.name[locale],
                <>
                  {list("list.facts", { dishes: countPlaces(available(m.sections)) })}
                  {m.isSample ? <Badge>{t("sample")}</Badge> : null}
                </>,
                () => fromTemplate(m),
              ),
            )}
          </ul>
        )}
      </section>
      {saved.length > 0 ? (
        <section>
          <h3 className="font-display text-h4 text-forest">{t("saved")}</h3>
          <ul className="divide-y divide-line">
            {saved.map((m) =>
              choice(m.id, m.name || list("menu.unnamed"), list("list.facts", { dishes: m.dishes }), () => take({ sections: available(m.sections) })),
            )}
          </ul>
        </section>
      ) : null}
      {onDone && countPlaces(draft.sections) > 0 ? (
        <section className="flex items-center justify-between gap-4 border-t border-line pt-4">
          <div>
            <p className="font-medium">{t("empty")}</p>
            <p className="text-small text-charcoal-muted">{t("emptyBody")}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => take({ sections: [], templateId: "" })} aria-label={`${t("use")}: ${t("empty")}`}>
            {t("use")}
          </Button>
        </section>
      ) : null}
    </div>
  );
}
