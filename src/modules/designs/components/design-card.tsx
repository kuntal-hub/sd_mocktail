"use client";

import * as React from "react";
import {
  CARD_COLORS,
  type CardLanguage,
  type InvitationContent,
  type InvitationTemplate,
  type MenuCardContent,
  type MenuTemplate,
} from "@/core/designs";
import { cn } from "@/lib/utils";
import { CARD_HEIGHT, CARD_WIDTH, type CardDictionary, type CardReply } from "./card-parts";
import { fitCard } from "./fit";
import { InvitationCard } from "./invitation-cards";
import { MenuCard } from "./menu-cards";

/** Everything that decides how a card looks. */
export type CardLook = { language: CardLanguage; colorSet: number; dictionary: CardDictionary } & (
  | { kind: "menu_card"; template: MenuTemplate; content: MenuCardContent }
  | { kind: "invitation"; template: InvitationTemplate; content: InvitationContent; photoUrl: string | null; reply?: CardReply | null }
);

export function Card(look: CardLook) {
  const colors = CARD_COLORS[look.template][look.colorSet] ?? CARD_COLORS[look.template][0];
  return look.kind === "menu_card" ? <MenuCard {...look} colors={colors} /> : <InvitationCard {...look} colors={colors} />;
}

/** The fonts of the cards, both scripts. They are the website's own, so this rarely waits. */
export async function cardFonts(): Promise<void> {
  const root = getComputedStyle(document.documentElement);
  const families = ["--font-tiro", "--font-anek"].map((name) => root.getPropertyValue(name)).filter(Boolean);
  await Promise.all(families.flatMap((family) => [`400 30px ${family}`, `600 30px ${family}`].map((font) => document.fonts.load(font, "অA")))).catch(() => null);
  await document.fonts.ready;
}

/**
 * A card at the width of the space it stands in. The card itself keeps its one size and is scaled as a
 * whole, so it breaks its lines at the same places on a phone, on paper and in the saved picture.
 */
export const DesignCard = React.memo(function DesignCard({
  look,
  onFit,
  className,
}: {
  look: CardLook;
  /** told whether all the words found room */
  onFit?: (fits: boolean) => void;
  className?: string;
}) {
  const frame = React.useRef<HTMLDivElement>(null);
  const [scale, setScale] = React.useState(0);

  React.useLayoutEffect(() => {
    const element = frame.current!;
    const measure = () => setScale(element.clientWidth / CARD_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const visible = scale > 0;
  React.useLayoutEffect(() => {
    if (!visible) return;
    const card = frame.current!.querySelector<HTMLElement>("[data-card]")!;
    let current = true;
    const run = () => {
      if (!current) return;
      const fits = fitCard(card);
      onFit?.(fits);
    };
    run();
    void cardFonts().then(run);
    return () => {
      current = false;
    };
  }, [look, visible, onFit]);

  return (
    <div ref={frame} className={cn("relative w-full overflow-hidden", className)} style={{ aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}` }}>
      <div className="card-scale" style={{ width: CARD_WIDTH, height: CARD_HEIGHT, transform: `scale(${scale})`, transformOrigin: "0 0", visibility: visible ? "visible" : "hidden" }}>
        <Card {...look} />
      </div>
    </div>
  );
});
