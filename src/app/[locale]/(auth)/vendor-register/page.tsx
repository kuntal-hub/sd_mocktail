import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/modules/users/components/auth-page";
import { VendorRegisterForm } from "@/modules/users/components/register-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.vendorRegister");
  return { title: t("title") };
}

export default async function VendorRegisterPage() {
  const t = await getTranslations("auth");
  return (
    <AuthPage
      title={t("vendorRegister.title")}
      lead={t("vendorRegister.lead")}
      links={[{ before: t("register.haveAccount"), label: t("login.toVendor"), href: "/vendor-login" }]}
    >
      <VendorRegisterForm />
    </AuthPage>
  );
}
