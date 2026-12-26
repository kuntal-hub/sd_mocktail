import type { Metadata } from "next";
import { PolicyPage, policyMetadata } from "@/components/site/policy-page";
import type { Locale } from "@/lib/i18n/routing";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/cancellation-refund">): Promise<Metadata> {
  return policyMetadata("cancellation", (await params).locale as Locale);
}

export default async function CancellationPage({ params }: PageProps<"/[locale]/cancellation-refund">) {
  return <PolicyPage policy="cancellation" locale={(await params).locale as Locale} />;
}
