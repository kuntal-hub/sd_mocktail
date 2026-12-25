"use client";

import { PrinterIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { type CardLook, cardFonts, DesignCard } from "./design-card";
import { SavePicture } from "./save-picture";

/** The card alone, with the few controls above it that stay off the paper. */
export function PrintSheet({ look }: { look: CardLook }) {
  const t = useTranslations("designs");
  const [busy, setBusy] = React.useState(false);
  return (
    <>
      <div className="print-tools mx-auto flex w-full max-w-3xl flex-col items-start gap-3 px-4 py-6">
        <div className="flex flex-wrap items-start gap-3">
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              const photos = Array.from(document.images, (image) => image.decode().catch(() => null));
              await Promise.all([cardFonts(), ...photos]);
              setBusy(false);
              window.print();
            }}
          >
            <PrinterIcon aria-hidden="true" />
            {t("printNow")}
          </Button>
          <SavePicture look={look} />
        </div>
        <p className="max-w-measure text-small text-charcoal-muted">{t("printGuide")}</p>
      </div>
      <div className="print-sheet mx-auto mb-12 w-full max-w-3xl px-4 print:p-0">
        <DesignCard look={look} className="shadow-float" />
      </div>
    </>
  );
}
