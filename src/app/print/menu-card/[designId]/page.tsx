import type { Metadata } from "next";
import { PrintDesign } from "../../print-design";

export const instant = false;
/** Browsers offer this as the name of the PDF. */
export const metadata: Metadata = { title: "Menu card" };

export default async function PrintMenuCardPage({ params, searchParams }: PageProps<"/print/menu-card/[designId]">) {
  const [{ designId }, { t }] = await Promise.all([params, searchParams]);
  return <PrintDesign kind="menu_card" id={designId} token={t} />;
}
