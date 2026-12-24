import type * as React from "react";
import { Link } from "@/lib/i18n/navigation";

/** Title, one line of context, the form, then where else someone might have meant to go. */
export function AuthPage({
  title,
  lead,
  children,
  links = [],
}: {
  title: string;
  lead: React.ReactNode;
  children: React.ReactNode;
  links?: { before?: string; label: string; href: string }[];
}) {
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-h2 text-forest">{title}</h1>
        <p className="wrap-anywhere text-charcoal-muted">{lead}</p>
      </div>
      {children}
      {links.length > 0 ? (
        <ul className="flex flex-col border-t border-line pt-4">
          {links.map((link) => (
            <li key={link.href} className="flex flex-wrap items-center gap-x-2">
              {link.before ? <span className="text-charcoal-muted">{link.before}</span> : null}
              <Link
                href={link.href}
                className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
