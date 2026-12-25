import type { Metadata } from "next";
import { fontVariables } from "@/lib/fonts";
import "../globals.css";
import "./print.css";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
/** Everything here belongs to someone, so nothing is prepared or shown before the check. */
export const instant = false;

/**
 * Root layout for pages made for paper (D-077): no menus, no website around them. The language comes
 * from the record that is printed (D-044), so each page marks its own.
 */
export default function PrintLayout({ children }: LayoutProps<"/print">) {
  return (
    <html lang="en" dir="ltr" className={fontVariables}>
      <body className="bg-ivory-deep">{children}</body>
    </html>
  );
}
