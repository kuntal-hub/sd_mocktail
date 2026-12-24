import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { Addresses, DeletionRequest, DetailsForm, EmailChoices } from "@/modules/customers/components/profile-forms";
import { getCustomerProfile } from "@/modules/customers/queries";
import { AccountSecurity } from "@/modules/users/components/account-security";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("title") };
}

export default async function CustomerProfilePage() {
  const customer = await customerPage();
  const profile = await getCustomerProfile(customer, customer.customerId);
  const t = await getTranslations("account");
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <PanelSection title={t("details.title")}>
        <DetailsForm profile={profile} />
      </PanelSection>
      <PanelSection title={t("addresses.title")} description={t("addresses.lead")}>
        <Addresses addresses={profile.addresses} />
      </PanelSection>
      <PanelSection title={t("emails.title")} description={t("emails.lead")}>
        <EmailChoices initial={profile.emails} />
      </PanelSection>
      <PanelSection title={t("security.title")}>
        <AccountSecurity />
      </PanelSection>
      <PanelSection title={t("deletion.title")} description={t("deletion.body")}>
        <DeletionRequest requestedAt={profile.deletionRequestedAt} />
      </PanelSection>
    </>
  );
}
