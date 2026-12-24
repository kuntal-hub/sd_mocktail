import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthPage } from "@/modules/users/components/auth-page";
import { SignInForm } from "@/modules/users/components/sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("vendorTitle") };
}

/** The same door as /login with wording for vendors (PUB-18, D-042); each person lands in their own panel. */
export default async function VendorLoginPage({ searchParams }: PageProps<"/[locale]/vendor-login">) {
  const t = await getTranslations("auth.login");
  return (
    <AuthPage
      title={t("vendorTitle")}
      lead={t("vendorLead")}
      links={[
        { before: t("vendorNoAccount"), label: t("vendorRegister"), href: "/vendor-register" },
        { before: t("isCustomer"), label: t("toCustomer"), href: "/login" },
      ]}
    >
      <Suspense fallback={<Skeleton className="h-80 w-full" />}>
        <FormFor query={searchParams} />
      </Suspense>
    </AuthPage>
  );
}

async function FormFor({ query }: { query: PageProps<"/[locale]/vendor-login">["searchParams"] }) {
  const { next } = await query;
  return <SignInForm next={typeof next === "string" ? next : undefined} />;
}
