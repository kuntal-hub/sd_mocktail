import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { reportPath, REPORTS } from "@/modules/reports/kinds";

export const metadata: Metadata = { title: "Reports" };
export const instant = false;

export default async function ReportsPage() {
  await ownerPage();
  return (
    <>
      <PageHeader title="Reports" description="All of them read the same accounts, so for the same dates they always agree. Each can be printed or saved as a CSV file." />
      <ul className="max-w-3xl divide-y divide-line rounded-panel border border-line bg-white">
        {REPORTS.map((r) => (
          <li key={r.key} className="px-4 py-3 sm:px-5">
            <Link href={reportPath(r.key)} prefetch={false} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
              {r.title}
            </Link>
            <p className="text-charcoal-muted">{r.text}</p>
          </li>
        ))}
      </ul>
      <p className="mt-6 max-w-measure text-charcoal-muted">
        Lists of single payments, expenses and commissions are in{" "}
        <Link href="/admin/backup" className="text-forest underline underline-offset-4">
          Backup &amp; Export
        </Link>
        .
      </p>
    </>
  );
}
