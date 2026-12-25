"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { type CardLook, DesignCard } from "./design-card";
import { SavePicture } from "./save-picture";

/** A card seen through its private link: to read, keep as a picture or print, and nothing else. */
export function SharedDesign({ look, printHref }: { look: CardLook; printHref: string }) {
  const t = useTranslations("designs");
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <DesignCard look={look} className="rounded-crisp shadow-float" />
      <div className="flex flex-wrap items-start justify-center gap-3">
        <SavePicture look={look} />
        <Button asChild variant="quiet">
          <a href={printHref} target="_blank" rel="noreferrer">
            {t("openPrint")}
          </a>
        </Button>
      </div>
    </div>
  );
}
