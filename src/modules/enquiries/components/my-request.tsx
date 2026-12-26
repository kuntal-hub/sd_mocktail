import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import type { CustomerActor } from "@/lib/auth/guards";
import { getSiteProfile, whatsappLink } from "@/modules/business/site";
import { MenuText } from "@/modules/menus/components/menu-text";
import { getMyRequest } from "../my-request";

/** The menu and services of a request on the customer's booking page (CUS-06), and a message with its number (CUS-13). */
export async function MyRequestParts({ customer, bookingId, number, locale }: { customer: CustomerActor; bookingId: string; number: string; locale: "en" | "bn" }) {
  const [t, types, parts, request, { whatsapp }] = await Promise.all([
    getTranslations("booking.request"),
    getTranslations("pricing.cateringTypes"),
    getTranslations("pricing.components"),
    getMyRequest(customer, bookingId),
    getSiteProfile(customer),
  ]);
  const say = (text: { en: string; bn: string }) => text[locale] || text.en;
  const catering = request?.catering;
  return (
    <>
      {request && (catering || request.services.length > 0) ? (
        <PanelSection title={t("title")} description={t("lead", { number: request.number })}>
          <div className="flex flex-col gap-6">
            {request.services.length > 0 ? (
              <ul className="list-disc pl-5">
                {request.services.map((s, i) => (
                  <li key={i}>
                    {say(s.name)}
                    {s.variant ? `, ${say(s.variant)}` : ""}
                    {s.qty !== null && s.qty > 1 ? ` × ${s.qty}` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            {catering ? (
              <div>
                <p className="font-medium">{types(catering.type)}</p>
                {catering.components.length > 0 ? <p className="text-charcoal-muted">{catering.components.map((key) => parts(key)).join(", ")}</p> : null}
              </div>
            ) : null}
            {catering && catering.menu.length > 0 ? (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-medium text-forest underline underline-offset-4">
                  {t("menu", { count: catering.menu.reduce((n, s) => n + s.places.length, 0) })}
                </summary>
                <MenuText or={t("or")} className="mt-3 grid gap-x-10 gap-y-6 sm:grid-cols-2" sections={catering.menu.map((s) => ({ title: say(s.title), places: s.places.map((p) => p.map(say)) }))} />
              </details>
            ) : null}
          </div>
        </PanelSection>
      ) : null}
      {whatsapp ? (
        <PanelSection title={t("contact")}>
          <Button asChild variant="secondary">
            <a href={whatsappLink(whatsapp, t("whatsappText", { number }))} target="_blank" rel="noreferrer">
              {t("whatsapp")}
            </a>
          </Button>
        </PanelSection>
      ) : null}
    </>
  );
}