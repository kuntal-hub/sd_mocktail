import type { Metadata } from "next";
import { PolicyPage, policyMetadata } from "@/components/site/policy-page";
import type { Locale } from "@/lib/i18n/routing";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">): Promise<Metadata> {
  return policyMetadata("terms", (await params).locale as Locale);
}

export default async function TermsPage({ params }: PageProps<"/[locale]/terms">) {
  return <PolicyPage policy="terms" locale={(await params).locale as Locale} />;
}
