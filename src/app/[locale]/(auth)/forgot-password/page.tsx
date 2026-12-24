import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/modules/users/components/auth-page";
import { ForgotPasswordForm } from "@/modules/users/components/sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.forgot");
  return { title: t("title") };
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth.forgot");
  return (
    <AuthPage title={t("title")} lead={t("lead")} links={[{ label: t("back"), href: "/login" }]}>
      <ForgotPasswordForm />
    </AuthPage>
  );
}
