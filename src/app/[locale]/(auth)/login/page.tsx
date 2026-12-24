import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthPage } from "@/modules/users/components/auth-page";
import { SignInForm } from "@/modules/users/components/sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("title") };
}

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/login">) {
  const t = await getTranslations("auth.login");
  return (
    <AuthPage
      title={t("title")}
      lead={t("lead")}
      links={[
        { before: t("noAccount"), label: t("register"), href: "/register" },
        { before: t("isVendor"), label: t("toVendor"), href: "/vendor-login" },
      ]}
    >
      <Suspense fallback={<Skeleton className="h-80 w-full" />}>
        <FormFor query={searchParams} />
      </Suspense>
    </AuthPage>
  );
}

async function FormFor({ query }: { query: PageProps<"/[locale]/login">["searchParams"] }) {
  const { next, changed } = await query;
  return <SignInForm next={typeof next === "string" ? next : undefined} changed={changed === "1"} />;
}
