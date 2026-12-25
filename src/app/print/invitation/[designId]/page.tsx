import type { Metadata } from "next";
import { PrintDesign } from "../../print-design";

export const instant = false;
/** Browsers offer this as the name of the PDF. */
export const metadata: Metadata = { title: "Invitation" };

export default async function PrintInvitationPage({ params, searchParams }: PageProps<"/print/invitation/[designId]">) {
  const [{ designId }, { t }] = await Promise.all([params, searchParams]);
  return <PrintDesign kind="invitation" id={designId} token={t} />;
}
