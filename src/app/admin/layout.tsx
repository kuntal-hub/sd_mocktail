import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { AppProviders } from "@/components/providers";
import { fontVariables } from "@/lib/fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: { default: "Owner panel", template: "%s | SD Mocktail owner panel" },
  robots: { index: false, follow: false },
};

/**
 * Root layout for the owner panel (/admin). English only (PD-04); shared UI components still read
 * their few built-in labels (close, loading) from the English messages.
 * Phase 2 adds owner sign-in and the panel shell.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="en" dir="ltr" className={fontVariables}>
      <body className="surface-ivory">
        <NextIntlClientProvider locale="en">
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
