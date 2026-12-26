"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import { waitingDrafts } from "@/store/mirror";
import type { DraftKind } from "../draft";

/** Package and service pages carry the package or service in their address. */
function pathOf(kind: DraftKind, scope: string): string {
  const named = kind === "package" || kind === "service";
  if (/^[a-f0-9]{24}$/.test(scope)) return named ? `/build/${kind}/draft/${scope}` : `/build/${kind}/${scope}`;
  return named ? `/build/${kind}/${scope}` : `/build/${kind}`;
}

const never = () => () => undefined;
const read = () => JSON.stringify(waitingDrafts());

/**
 * Work a guest made before signing in, kept only in this browser. Registering ends on the account's
 * start page, so the way back to it is here (D-049). Opening it saves it.
 */
export function WaitingDrafts() {
  const t = useTranslations("builder");
  const waiting = JSON.parse(React.useSyncExternalStore(never, read, () => "[]")) as ReturnType<typeof waitingDrafts>;
  return waiting.map(({ kind, scope, name }) => (
    <section key={`${kind}-${scope}`} className="mb-6 flex flex-col gap-4 rounded-panel border border-gold-ink/40 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-display text-h4 text-forest">{t("list.waitingTitle")}</h2>
        <p className="max-w-measure">{t("list.waitingBody", { name: name || t("menu.unnamed") })}</p>
      </div>
      <Button asChild className="shrink-0">
        <Link href={pathOf(kind, scope)}>{t("list.waitingOpen")}</Link>
      </Button>
    </section>
  ));
}
