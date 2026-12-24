import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/modules/users/components/auth-page";
import { CustomerRegisterForm } from "@/modules/users/components/register-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.register");
  return { title: t("title") };
}

export default async function RegisterPage() {
  const t = await getTranslations("auth");
  return (
    <AuthPage
      title={t("register.title")}
      lead={t("register.lead")}
      links={[
        { before: t("register.haveAccount"), label: t("register.signIn"), href: "/login" },
        { before: t("login.isVendor"), label: t("login.vendorRegister"), href: "/vendor-register" },
      ]}
    >
      <CustomerRegisterForm />
    </AuthPage>
  );
}
