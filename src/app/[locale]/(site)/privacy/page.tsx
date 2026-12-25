import type { Metadata } from "next";
import { PolicyPage, policyMetadata } from "@/components/site/policy-page";
import type { Locale } from "@/lib/i18n/routing";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  return policyMetadata("privacy", (await params).locale as Locale);
}

export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy">) {
  return <PolicyPage policy="privacy" locale={(await params).locale as Locale} />;
}
