"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { DECOR_AREAS, type DecorArea } from "@/modules/themes/constants";
import type { StudioChoices } from "../queries";
import type { ConceptValues } from "../schema";
import { BasicFields, type Basics, emptyLook, PaletteStrip } from "./fields";

const TILE =
  "flex min-h-14 cursor-pointer items-center gap-3 rounded-crisp border border-line-strong bg-white px-4 py-3 hover:border-forest has-data-[state=checked]:border-forest has-data-[state=checked]:bg-ivory-deep";
const LATER = "later";

/**
 * The planner (AI-06): theme, colours and an idea for each part of the place, all from what the owner
 * keeps under Themes. Every choice starts with the theme; another theme's colours or ideas may be mixed in.
 */
export function LookPlanner({ choices, themeId, onReady }: { choices: StudioChoices; themeId: string; onReady: (look: ConceptValues) => void }) {
  const t = useTranslations("studio");
  const locale = useLocale() === "bn" ? "bn" : "en";
  const { themes } = choices;
  const [basics, setBasics] = React.useState<Basics>({ eventTypeId: "", setting: "" });
  const [chosen, setChosen] = React.useState(themeId || themes[0]?.id || "");
  const [colours, setColours] = React.useState("");
  const [parts, setParts] = React.useState<Partial<Record<DecorArea, string>>>({});
  const theme = themes.find((x) => x.id === chosen);
  const palette = themes.find((x) => x.id === (colours || chosen));
  const ideaOf = (id: string, area: DecorArea) => themes.find((x) => x.id === id)?.ideas.find((i) => i.area === area)?.text[locale] ?? "";
  /** the theme whose idea is taken for a part: the chosen one until the customer picks another */
  const takenFor = (area: DecorArea) => parts[area] ?? (ideaOf(chosen, area) ? chosen : LATER);

  if (!theme) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p>{t("planner.noThemes")}</p>
        <Button onClick={() => onReady(emptyLook({ name: t("planner.own") }))}>{t("planner.make")}</Button>
      </div>
    );
  }
  return (
    <div className="flex max-w-3xl flex-col gap-10">
      <BasicFields choices={choices} value={basics} onChange={setBasics} />
      <section aria-labelledby="look-theme">
        <h3 id="look-theme" className="mb-3 font-medium">
          {t("theme")}
        </h3>
        <RadioGroup
          aria-labelledby="look-theme"
          value={chosen}
          onValueChange={(id) => {
            setChosen(id);
            setColours("");
            setParts({});
          }}
          className="sm:grid-cols-2"
        >
          {themes.map((x) => (
            <label key={x.id} className={TILE}>
              <RadioGroupItem value={x.id} />
              <span className="min-w-0 flex-1 font-medium">{x.name[locale]}</span>
              <PaletteStrip colours={x.palette.map((c) => c.hex)} />
            </label>
          ))}
        </RadioGroup>
        <p className="mt-4 max-w-measure text-charcoal-muted">{theme.story[locale]}</p>
      </section>
      <section aria-labelledby="look-colours">
        <h3 id="look-colours" className="mb-3 font-medium">
          {t("planner.colours")}
        </h3>
        <RadioGroup aria-labelledby="look-colours" value={colours || chosen} onValueChange={setColours}>
          {themes
            .filter((x) => x.palette.length > 0)
            .map((x) => (
              <label key={x.id} htmlFor={`colours-${x.id}`} className={TILE}>
                <RadioGroupItem id={`colours-${x.id}`} value={x.id} />
                <span className="sr-only">{t("planner.coloursOf", { theme: x.name[locale] })}: </span>
                <span className="min-w-0 flex-1">{x.palette.map((c) => c.name[locale]).join(", ")}</span>
                <PaletteStrip colours={x.palette.map((c) => c.hex)} />
              </label>
            ))}
        </RadioGroup>
      </section>
      <section aria-labelledby="look-parts">
        <h3 id="look-parts" className="mb-3 font-medium">
          {t("planner.parts")}
        </h3>
        <div className="divide-y divide-line border-y border-line">
          {DECOR_AREAS.map((area) => {
            const options = themes.filter((x) => ideaOf(x.id, area));
            const taken = takenFor(area);
            if (options.length === 0) return null;
            return (
              <details key={area} className="group">
                <summary className="flex min-h-14 cursor-pointer flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
                  <span className="w-28 shrink-0 font-medium text-forest">{t(`areas.${area}`)}</span>
                  <span className="min-w-0 flex-1 basis-60 group-open:text-charcoal-muted">{taken === LATER ? t("planner.later") : ideaOf(taken, area)}</span>
                </summary>
                <RadioGroup aria-label={t(`areas.${area}`)} value={taken} onValueChange={(id) => setParts({ ...parts, [area]: id })} className="pt-1 pb-5">
                  {options.map((x) => (
                    <label key={x.id} className={TILE}>
                      <RadioGroupItem value={x.id} />
                      <span className="min-w-0 flex-1">
                        {ideaOf(x.id, area)}
                        <span className="block text-small text-charcoal-muted">{t("planner.from", { theme: x.name[locale] })}</span>
                      </span>
                    </label>
                  ))}
                  <label className={TILE}>
                    <RadioGroupItem value={LATER} />
                    <span>{t("planner.later")}</span>
                  </label>
                </RadioGroup>
              </details>
            );
          })}
        </div>
      </section>
      <Button
        className="self-start"
        onClick={() =>
          onReady(
            emptyLook({
              ...basics,
              themeId: chosen,
              name: theme.name[locale],
              story: theme.story[locale],
              palette: (palette?.palette ?? []).map((c) => ({ name: c.name[locale], hex: c.hex })),
              areas: DECOR_AREAS.map((area) => ({ area, text: ideaOf(takenFor(area), area) })),
            }),
          )
        }
      >
        {t("planner.make")}
      </Button>
    </div>
  );
}
