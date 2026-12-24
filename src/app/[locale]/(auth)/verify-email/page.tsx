import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthPage } from "@/modules/users/components/auth-page";
import { VerifyEmailForm } from "@/modules/users/components/sign-in-form";
import { REGISTRATION_COOKIE } from "@/modules/users/constants";
import { findPendingRegistration } from "@/modules/users/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.verify");
  return { title: t("title") };
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80 w-full" />}>
      <Verify />
    </Suspense>
  );
}

async function Verify() {
  await connection(); // the lookup compares expiry times, so it must run per request
  const t = await getTranslations("auth");
  const token = (await cookies()).get(REGISTRATION_COOKIE)?.value;
  const pending = token ? await findPendingRegistration(token) : null;
  if (!pending) {
    return (
      <AuthPage
        title={t("verify.title")}
        lead={t("errors.registrationExpired")}
        links={[
          { label: t("login.register"), href: "/register" },
          { label: t("login.vendorRegister"), href: "/vendor-register" },
          { label: t("register.signIn"), href: "/login" },
        ]}
      >
        {null}
      </AuthPage>
    );
  }
  return (
    <AuthPage
      title={t("verify.title")}
      lead={t("verify.lead", { email: pending.email })}
      links={[
        { label: t("verify.startAgain"), href: pending.role === "vendor" ? "/vendor-register" : "/register" },
        { before: t("register.haveAccount"), label: t("register.signIn"), href: "/login" },
      ]}
    >
      <VerifyEmailForm />
    </AuthPage>
  );
}
