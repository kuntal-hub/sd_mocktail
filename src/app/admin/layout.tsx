import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { ownerMessages } from "@/components/admin/owner-messages";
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
 * Sign-in pages are in (auth); everything else is in (panel), behind the owner guard.
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // Only what shared components and forms use in the browser.
  const { ui, common, errors, validation, auth, account, notifications, pricing } = await getMessages({ locale: "en" });
  return (
    <html lang="en" dir="ltr" className={fontVariables}>
      <body className="surface-ivory">
        <NextIntlClientProvider locale="en" messages={{ ui, common, errors, validation, auth, account, notifications, pricing, ...ownerMessages }}>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
