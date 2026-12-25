"use client";

import { DownloadIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { createPortal } from "react-dom";
import { FormMessage } from "@/components/forms/form-message";
import { Button } from "@/components/ui/button";
import { Card, cardFonts, type CardLook } from "./design-card";
import { fitCard } from "./fit";
import { cardPicture } from "./picture";

/**
 * Makes and downloads the picture of a card. It draws the card once more at full size outside the
 * screen, so the picture holds only what is really on the card, whatever the preview shows.
 */
export function SavePicture({ look, variant = "secondary" }: { look: CardLook; variant?: "primary" | "secondary" }) {
  const t = useTranslations("designs");
  const [state, setState] = React.useState<"idle" | "busy" | "done" | "failed">("idle");
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant={variant} loading={state === "busy"} onClick={() => setState("busy")}>
        <DownloadIcon aria-hidden="true" />
        {t("savePicture")}
      </Button>
      {state === "done" ? <FormMessage tone="success">{t("pictureDone")}</FormMessage> : null}
      <FormMessage>{state === "failed" ? t("pictureFailed") : null}</FormMessage>
      {state === "busy" ? <OffScreen look={look} onDone={(ok) => setState(ok ? "done" : "failed")} /> : null}
    </div>
  );
}

function OffScreen({ look, onDone }: { look: CardLook; onDone: (ok: boolean) => void }) {
  const holder = React.useRef<HTMLDivElement>(null);
  const finish = React.useEffectEvent(onDone);
  const name = look.kind === "menu_card" ? "menu-card.png" : "invitation.png";
  React.useEffect(() => {
    let current = true;
    const make = async () => {
      const card = holder.current!.querySelector<HTMLElement>("[data-card]")!;
      await cardFonts();
      fitCard(card);
      const picture = await cardPicture(card);
      if (!current) return;
      if (!picture) return finish(false);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(picture);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      finish(true);
    };
    make().catch((error: unknown) => {
      console.error("The picture of the card could not be made.", error);
      if (current) finish(false);
    });
    return () => {
      current = false;
    };
  }, [name]);
  return createPortal(
    <div ref={holder} aria-hidden="true" inert style={{ position: "fixed", left: -20_000, top: 0 }}>
      <Card {...look} />
    </div>,
    document.body,
  );
}
