import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { InvitationEditor } from "@/modules/designs/components/invitation-editor";
import { getOwnDesign } from "@/modules/designs/queries";
import { designTexts, newInvitation } from "@/modules/designs/texts";
import { listShareLinks } from "@/modules/shares/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("designs");
  return { title: t("invitationTitle") };
}

/** "new" starts a card that exists only on the screen until it is saved. */
export default async function InvitationPage({ params }: PageProps<"/[locale]/account/designs/invitations/[id]">) {
  const [customer, { id }] = [await customerPage(), await params];
  const [t, texts, locale] = await Promise.all([getTranslations("designs"), designTexts(), getLocale()]);
  const saved = id === "new" ? null : /^[0-9a-f]{24}$/.test(id) ? await getOwnDesign(customer, customer.customerId, new Types.ObjectId(id)) : null;
  if (id !== "new" && saved?.kind !== "invitation") notFound();
  const design = saved?.kind === "invitation" ? saved : null;
  const links = design ? await listShareLinks(customer, "design", new Types.ObjectId(design.id)) : [];
  return (
    <>
      <PageHeader
        breadcrumbs={
          <Link href="/account/designs" className="inline-flex min-h-11 items-center self-start text-small underline underline-offset-4">
            {t("back")}
          </Link>
        }
        title={t("invitationTitle")}
        description={t("invitationLead")}
      />
      <InvitationEditor
        key={id}
        saved={design}
        links={links}
        initial={design ?? { template: "mandap", colorSet: 0, language: locale === "bn" ? "bn" : "en", content: newInvitation(texts, "wedding"), photoId: null }}
        dictionary={texts.dictionary}
        samples={texts.samples}
        starters={texts.starters}
      />
    </>
  );
}
