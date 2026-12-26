"use client";

import { XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { IconButton } from "@/components/ui/button";
import { useListAction } from "@/modules/menus/components/saved-menus";
import type { VendorWish } from "@/modules/vendors/public";
import { wishVendorAction } from "../actions";

/** The vendors a customer would like for one event; they can be taken off until the plan is sent. */
export function VendorWishes({ eventId, wishes, canChange }: { eventId: string; wishes: VendorWish[]; canChange: boolean }) {
  const t = useTranslations("compare.wishes");
  const run = useListAction();
  return (
    <ul className="flex max-w-xl flex-col divide-y divide-line border-y border-line">
      {wishes.map((w) => (
        <li key={w.id} className="flex min-h-12 items-center justify-between gap-4 py-1">
          <span className={w.name ? "wrap-anywhere" : "text-charcoal-muted"}>{w.name ?? t("gone")}</span>
          {canChange ? (
            <IconButton label={t("remove", { name: w.name ?? t("gone") })} onClick={() => void run(wishVendorAction({ eventId, vendorId: w.id, on: false }), t("removed")).catch(() => {})}>
              <XIcon />
            </IconButton>
          ) : null}
        </li>
      ))}
    </ul>
  );
}