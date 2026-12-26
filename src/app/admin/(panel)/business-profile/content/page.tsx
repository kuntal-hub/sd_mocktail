import type { Metadata } from "next";
import Link from "next/link";
import { BusinessTabs } from "@/components/admin/business-tabs";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { BLOCKS, isPolicy } from "@/modules/content/blocks";
import { type BlockSummary, listBlocks } from "@/modules/content/queries";

export const metadata: Metadata = { title: "Website texts" };
export const instant = false;

function State({ block }: { block: BlockSummary }) {
  if (isPolicy(block.key)) {
    return block.reviewed ? <StatusPill tone="success">Confirmed</StatusPill> : <StatusPill tone="warning">Draft: please review</StatusPill>;
  }
  if (block.key === "hero") {
    return block.hasText ? <StatusPill tone="success">Your text</StatusPill> : <StatusPill tone="neutral">Standard text</StatusPill>;
  }
  const shown = block.items > 0 || block.hasText;
  return shown ? <StatusPill tone="success">On the website</StatusPill> : <StatusPill tone="neutral">Empty, not shown</StatusPill>;
}

export default async function ContentPage() {
  const owner = await ownerPage();
  const blocks = await listBlocks(owner);
  return (
    <>
      <PageHeader title="Website texts" description="What visitors read, in English and Bengali. Changes appear on the website at once." />
      <BusinessTabs current="content" />
      <ul className="divide-y divide-line rounded-panel border border-line bg-white">
        {blocks.map((block) => (
          <li key={block.key} className="flex flex-col items-start gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="max-w-measure">
              <h2 className="font-sans text-body font-medium">
                <Link
                  href={`/admin/business-profile/content/${block.key}`}
                  className="inline-flex min-h-11 items-center text-forest underline underline-offset-4"
                >
                  {BLOCKS[block.key].name}
                </Link>
              </h2>
              <p className="text-charcoal-muted">{BLOCKS[block.key].about}</p>
            </div>
            <State block={block} />
          </li>
        ))}
      </ul>
    </>
  );
}
