"use client";

import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, RefreshCwIcon, XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Button, IconButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DietMark } from "@/modules/food/components/diet-mark";
import type { DraftSection, DraftSlot } from "../../draft";
import { canStep, chooseOption, countPlaces, moveSlot, removeOption, removeSlot, stepSlot } from "../../edit";
import { useBuilder } from "./builder-context";
import { DishFacts } from "./dish-browser";
import { ReplaceDish } from "./replace-dish";
import { type DragState, useDragOrder } from "./use-drag-order";
import { useRowMotion } from "./use-row-motion";

/** The menu itself (MB-03, MB-08): sections with their dishes, moved by drag, buttons or arrow keys. */
export function MenuEditor({ empty, actions }: { empty: React.ReactNode; actions?: React.ReactNode }) {
  const t = useTranslations("builder.editor");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, dishInfo, locks } = useBuilder();
  const { sections } = draft;
  const root = React.useRef<HTMLDivElement>(null);
  const [replacing, setReplacing] = React.useState<{ slotKey: string; dishId: string } | null>(null);
  const [spoken, setSpoken] = React.useState("");
  const count = countPlaces(sections);
  useRowMotion(root, sections.flatMap((s) => [s.key, ...s.slots.map((x) => x.key)]).join(" "));

  /** Moves a dish and says where it went; screen readers do not see the row move. */
  const move = (slotKey: string, change: (sections: readonly DraftSection[]) => DraftSection[]) => {
    edit((d) => {
      const next = change(d.sections);
      const section = next.find((s) => s.slots.some((x) => x.key === slotKey));
      if (!section) return null;
      const position = section.slots.findIndex((x) => x.key === slotKey) + 1;
      const dish = dishInfo(served(section.slots[position - 1]!)).name[locale];
      setSpoken(t("moved", { dish, position, total: section.slots.length, section: section.title[locale] || section.title.en }));
      return { sections: next };
    });
  };
  const { drag, begin } = useDragOrder(root, (key, target) => move(key, (s) => moveSlot(s, key, target.section, target.index)));

  return (
    <section aria-labelledby="your-menu" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 id="your-menu" className="font-display text-h3 text-forest">
          {t("title")}
        </h2>
        <p className="text-small text-charcoal-muted">{t("count", { count })}</p>
      </div>
      {actions}
      {count === 0 ? (
        empty
      ) : (
        <>
          {locks.menu ? null : <p className="text-small text-charcoal-muted">{t("reorderHelp")}</p>}
          <div ref={root} className="flex flex-col gap-6">
            {sections.map((section) => (
              <div key={section.key} data-section-key={section.key}>
                <h3 className="font-display text-h4 text-forest">{section.title[locale] || section.title.en}</h3>
                <ol className="mt-2 flex flex-col">
                  {section.slots.map((slot, i) => (
                    <Slot
                      key={slot.key}
                      slot={slot}
                      drag={drag}
                      lineBefore={drag?.target?.section === section.key && drag.target.index === i}
                      lineAfter={drag?.target?.section === section.key && drag.target.index === section.slots.length && i === section.slots.length - 1}
                      onHandle={(event, tap) => begin(slot.key, event, tap)}
                      onStep={(step) => move(slot.key, (s) => stepSlot(s, slot.key, step))}
                      onReplace={(dishId) => setReplacing({ slotKey: slot.key, dishId })}
                    />
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="sr-only" role="status">
        {spoken}
      </p>
      {replacing ? <ReplaceDish {...replacing} onClose={() => setReplacing(null)} /> : null}
    </section>
  );
}

const served = (slot: DraftSlot): string => (slot.options.find((o) => o.isDefault) ?? slot.options[0]!).menuItemId;

function Slot({
  slot,
  drag,
  lineBefore,
  lineAfter,
  onHandle,
  onStep,
  onReplace,
}: {
  slot: DraftSlot;
  drag: DragState | null;
  lineBefore: boolean;
  lineAfter: boolean;
  onHandle: (event: React.PointerEvent<HTMLElement>, onTap: () => void) => void;
  onStep: (step: -1 | 1) => void;
  onReplace: (dishId: string) => void;
}) {
  const t = useTranslations("builder.editor");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, dishInfo, locks } = useBuilder();
  const [moving, setMoving] = React.useState(false);
  const info = dishInfo(served(slot));
  const name = info.name[locale];
  const can = canStep(draft.sections, slot.key);
  const dragged = drag?.key === slot.key;
  const several = slot.options.length > 1;

  const buttons = (className?: string) => (
    <div className={cn("flex", className)}>
      <IconButton label={t("up", { dish: name })} disabled={!can.up} onClick={() => onStep(-1)}>
        <ArrowUpIcon aria-hidden="true" />
      </IconButton>
      <IconButton label={t("down", { dish: name })} disabled={!can.down} onClick={() => onStep(1)}>
        <ArrowDownIcon aria-hidden="true" />
      </IconButton>
    </div>
  );

  return (
    <li
      data-slot-key={slot.key}
      style={dragged ? { transform: `translateY(${drag.dy}px)` } : undefined}
      className={cn(
        "relative -mt-px border border-line bg-white first:rounded-t-crisp last:rounded-b-crisp",
        dragged && "z-10 rounded-crisp border-forest shadow-float",
      )}
    >
      {!dragged && lineBefore ? <DropLine className="-top-0.5" /> : null}
      {!dragged && lineAfter ? <DropLine className="-bottom-0.5" /> : null}
      <div className="flex items-start gap-1 py-1.5 pr-1">
        {locks.menu ? (
          <span className="w-3 shrink-0" />
        ) : (
          <button
            type="button"
            aria-label={t("move", { dish: name })}
            title={t("moveHelp")}
            aria-expanded={moving}
            onPointerDown={(event) => onHandle(event, () => setMoving((m) => !m))}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                onStep(event.key === "ArrowUp" ? -1 : 1);
              } else if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setMoving((m) => !m);
              }
            }}
            className={cn("flex size-11 shrink-0 touch-none items-center justify-center rounded-crisp text-charcoal-muted hover:text-forest", dragged ? "cursor-grabbing" : "cursor-grab")}
          >
            <GripVerticalIcon className="size-5" aria-hidden="true" />
          </button>
        )}
        <div className="min-w-0 flex-1 py-2">
          {several ? (
            <p className="pt-0.5 text-small text-charcoal-muted">{t(slot.rule === "choose_one" ? "chooseOne" : "alternatives")}</p>
          ) : (
            <>
              <p className="font-medium">{name}</p>
              {info.dish ? <DishFacts dish={info.dish} /> : <p className="text-small font-medium text-danger">{t("unavailable")}</p>}
            </>
          )}
        </div>
        {locks.menu ? null : (
          <>
            {buttons("max-lg:hidden")}
            <IconButton label={t("replace", { dish: name })} onClick={() => onReplace(info.id)}>
              <RefreshCwIcon aria-hidden="true" />
            </IconButton>
            <IconButton
              label={t("remove", { dish: name })}
              onClick={() => edit((d) => ({ sections: removeSlot(d.sections, slot.key) }), { kind: "removed", dishId: info.id })}
            >
              <XIcon aria-hidden="true" />
            </IconButton>
          </>
        )}
      </div>
      {several ? <Choices slot={slot} className={cn("pr-3 pb-3", locks.menu ? "pl-4" : "pl-13")} /> : null}
      {/* On phones and tablets the buttons open under the row when the handle is tapped, so names keep their room. */}
      {moving && !locks.menu ? buttons("justify-center border-t border-line lg:hidden") : null}
    </li>
  );
}

const DropLine = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 z-20 h-1 rounded-pill bg-gold-ink", className)} />
);

/** A place with several dishes: one is chosen, or some are served side by side (MENU-01). */
function Choices({ slot, className }: { slot: DraftSlot; className?: string }) {
  const t = useTranslations("builder.editor");
  const locale = useLocale() as "en" | "bn";
  const { edit, dishInfo, locks } = useBuilder();
  const label = t(slot.rule === "choose_one" ? "chooseOne" : "alternatives");
  return (
    <fieldset aria-label={label} className={cn("min-w-0", className)}>
      <ul className="flex flex-wrap gap-2">
        {slot.options.map((o) => {
          const { name, dish } = dishInfo(o.menuItemId);
          return (
            <li key={o.menuItemId}>
              <button
                type="button"
                aria-pressed={o.isDefault}
                disabled={!dish || (locks.menu && slot.rule !== "choose_one")}
                onClick={() => edit((d) => ({ sections: chooseOption(d.sections, slot.key, o.menuItemId) }))}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-pill border border-line-strong bg-white px-4 text-left hover:border-forest",
                  "aria-pressed:border-forest aria-pressed:bg-forest/8 aria-pressed:font-medium aria-pressed:text-forest",
                  !dish && "line-through opacity-60",
                )}
              >
                {dish ? <DietMark diet={dish.diet} /> : null}
                {name[locale]}
              </button>
            </li>
          );
        })}
      </ul>
      {slot.options.map((o) =>
        dishInfo(o.menuItemId).dish ? null : (
          <p key={o.menuItemId} className="mt-2 flex flex-wrap items-center gap-2 text-small font-medium text-danger">
            {`${dishInfo(o.menuItemId).name[locale]}: ${t("unavailable")}`}
            {locks.menu ? null : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => edit((d) => ({ sections: removeOption(d.sections, slot.key, o.menuItemId) }), { kind: "removed", dishId: o.menuItemId })}
              >
                {t("remove", { dish: dishInfo(o.menuItemId).name[locale] })}
              </Button>
            )}
          </p>
        ),
      )}
    </fieldset>
  );
}

/** "Removed Papad. Undo" (MB-08). Stays until the next change, so nobody has to hurry. */
export function UndoLine({ className, serviceName }: { className?: string; serviceName?: (id: string) => string }) {
  const t = useTranslations("builder.editor");
  const locale = useLocale() as "en" | "bn";
  const { state, dishInfo, undo } = useBuilder();
  const label = state.undo?.label;
  const text = !label
    ? ""
    : label.kind === "removed"
      ? t("removed", { dish: dishInfo(label.dishId).name[locale] })
      : label.kind === "service"
        ? t("removedService", { service: serviceName?.(label.serviceId) ?? "" })
        : t(label.kind === "saving" ? "savingTaken" : "replacedMenu");
  return (
    <div role="status" className={cn("sticky z-30", className)}>
      {label ? (
        <div className="surface-forest flex items-center justify-between gap-4 rounded-crisp py-1 pr-1 pl-4 shadow-float">
          <span>{text}</span>
          <Button variant="quiet" onClick={undo} className="font-semibold underline">
            {t("undo")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
