"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/core/dates";
import { Link } from "@/lib/i18n/navigation";
import { removeDesignAction } from "../actions";
import { type CardLook, DesignCard } from "./design-card";

export interface DesignListItem {
  id: string;
  /** "" when nothing on the card has been filled in */
  name: string;
  href: string;
  updatedAt: string;
  look: CardLook;
}

export function DesignList({ items }: { items: DesignListItem[] }) {
  const t = useTranslations("designs");
  const locale = useLocale() as "en" | "bn";
  const text = useErrorText();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <FormMessage>{error}</FormMessage>
      <ul className="grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => {
          const name = item.name || t("untitled");
          return (
            <li key={item.id} className="relative flex min-w-0 flex-col gap-3">
              <div aria-hidden="true" inert className="overflow-hidden rounded-crisp border border-line">
                <DesignCard look={item.look} />
              </div>
              <div className="flex flex-col items-start">
                <h3 className="font-medium wrap-anywhere">
                  <Link href={item.href} className="underline-offset-4 after:absolute after:inset-x-0 after:top-0 after:bottom-11 hover:underline">
                    {name}
                  </Link>
                </h3>
                <p className="text-small text-charcoal-muted">{t(`kind.${item.look.kind}`)}</p>
                <p className="text-small text-charcoal-muted">{t("changed", { date: formatDate(new Date(item.updatedAt), locale) })}</p>
                <ConfirmDialog
                  title={t("removeTitle")}
                  description={t("removeBody")}
                  confirmLabel={t("remove")}
                  destructive
                  trigger={
                    <Button variant="quiet" size="sm" className="-ml-4 min-h-11" aria-label={t("removeNamed", { name })}>
                      {t("remove")}
                    </Button>
                  }
                  onConfirm={async () => {
                    const result = await removeDesignAction(item.id).catch(() => null);
                    setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
