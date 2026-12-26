import { Types } from "mongoose";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { ShareMenu } from "@/modules/menus/components/share-menu";
import { SharedMenu } from "@/modules/menus/components/shared-menu";
import { getSavedMenu, getSharedMenu } from "@/modules/menus/queries";
import { listShareLinks } from "@/modules/shares/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder.share");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Private links to one of the customer's own menus, beside what the other person will read (MB-07). */
export default async function ShareMenuPage({ params }: PageProps<"/[locale]/account/menus/[menuId]/share">) {
  const customer = await customerPage();
  const { menuId } = await params;
  if (!(await getSavedMenu(customer, menuId))) notFound();
  const id = new Types.ObjectId(menuId);
  const [t, links, menu] = await Promise.all([getTranslations("builder.share"), listShareLinks(customer, "menu", id), getSharedMenu(customer, id)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <ShareMenu id={menuId} links={links} />
        <section aria-labelledby="they-see" className="flex flex-col gap-4">
          <h2 id="they-see" className="font-medium">
            {t("theySee")}
          </h2>
          {menu ? <SharedMenu menu={menu} /> : null}
        </section>
      </div>
    </>
  );
}
