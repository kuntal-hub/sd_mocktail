import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ownerPage } from "@/lib/auth/page-guards";
import { ReportView } from "@/modules/reports/components/admin/report-view";
import { findReport } from "@/modules/reports/kinds";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/admin/reports/[report]">): Promise<Metadata> {
  return { title: findReport((await params).report)?.title ?? "Reports" };
}

export default async function ReportPage({ params, searchParams }: PageProps<"/admin/reports/[report]">) {
  const owner = await ownerPage();
  const report = findReport((await params).report);
  // Profit and loss has its own page in the menu, and only that one.
  if (!report || report.key === "profit-loss") notFound();
  return <ReportView owner={owner} reportKey={report.key} query={await searchParams} />;
}
