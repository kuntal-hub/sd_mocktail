"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { QrPicture } from "@/lib/qr";

export interface UpiDetails {
  id: string;
  name: string;
  /** already written out, e.g. ₹50,000 */
  amount: string;
  note: string;
  link: string;
  qr: QrPicture;
}

/** PAY-03: the owner's UPI ID, a standard code and, on phones, the app itself. Nothing here says that money has moved. */
export function UpiPanel({ upi }: { upi: UpiDetails }) {
  const t = useTranslations("payment.upi");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(upi.id);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyYourself"));
    }
  };
  const facts = [
    { label: t("amount"), value: upi.amount, strong: true },
    { label: t("id"), value: upi.id },
    ...(upi.name ? [{ label: t("name"), value: upi.name }] : []),
    { label: t("note"), value: upi.note },
  ];
  // A margin of four squares is part of the standard; without it many apps cannot read the code.
  const { size, path } = upi.qr;
  return (
    <div className="flex flex-col gap-6 rounded-panel border border-line bg-white p-4 sm:flex-row sm:p-6">
      <svg
        role="img"
        aria-label={t("qr", { amount: upi.amount })}
        viewBox={`-4 -4 ${size + 8} ${size + 8}`}
        shapeRendering="crispEdges"
        className="size-52 shrink-0 self-center rounded-crisp bg-white text-black sm:self-start"
      >
        <path d={path} fill="currentColor" />
      </svg>
      <div className="flex min-w-0 flex-col gap-4">
        <dl className="flex flex-col gap-2">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="text-small text-charcoal-muted">{f.label}</dt>
              <dd className={f.strong ? "font-display text-h3 text-forest tabular-nums" : "wrap-anywhere select-all"}>{f.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-3">
          {/* Computers have no UPI app, so the button would do nothing there. */}
          <Button asChild className="md:hidden">
            <a href={upi.link}>{t("openApp")}</a>
          </Button>
          <Button type="button" variant="secondary" onClick={() => void copy()}>
            {t("copy")}
          </Button>
        </div>
      </div>
    </div>
  );
}
