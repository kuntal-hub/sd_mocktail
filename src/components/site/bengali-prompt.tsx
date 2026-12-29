"use client";

import { XIcon } from "lucide-react";
import * as React from "react";
import { Link, usePathname } from "@/lib/i18n/navigation";

const KEY = "sd-language-asked";
const listeners = new Set<() => void>();

const asked = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== null || /(?:^|; )NEXT_LOCALE=bn/.test(document.cookie);
  } catch {
    return true; // storage is blocked: asking on every page would be worse than not asking
  }
};
const remember = () => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // nothing to remember it with
  }
  for (const tell of listeners) tell();
};
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};

/** Asked once on an English page (PUB-21). A small bar, never over the content's first words, easy to close. */
export function BengaliPrompt({ label, yes, no }: { label: string; yes: string; no: string }) {
  const pathname = usePathname();
  const hidden = React.useSyncExternalStore(subscribe, asked, () => true);
  // It belongs to the first screen: it steps aside while the visitor reads on, and is back at the top.
  const [away, setAway] = React.useState(false);
  React.useEffect(() => {
    if (hidden) return;
    const look = () => setAway(window.scrollY > window.innerHeight * 0.5);
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [hidden]);
  if (hidden) return null;
  return (
    <section
      aria-label={label}
      data-language-prompt=""
      data-away={away || undefined}
      className="surface-ivory fixed bottom-4 left-4 z-30 flex items-center gap-1 rounded-pill border border-line p-1 pl-2 shadow-float transition-[translate,visibility] duration-300 ease-out data-away:invisible data-away:translate-y-24 low:side:hidden"
    >
      <Link href={pathname} locale="bn" lang="bn" hrefLang="bn" onClick={remember} className="inline-flex min-h-11 items-center rounded-pill bg-forest px-4 font-medium text-ivory">
        {yes}
      </Link>
      <button type="button" onClick={remember} aria-label={no} title={no} className="inline-flex size-11 items-center justify-center rounded-pill hover:bg-forest/6">
        <XIcon className="size-5" aria-hidden="true" />
      </button>
    </section>
  );
}
