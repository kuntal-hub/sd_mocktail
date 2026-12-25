import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { toLocalDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { ExpenseForm } from "@/modules/expenses/components/admin/expense-form";
import { activePartners } from "@/modules/partnership/queries";

export const metadata: Metadata = { title: "Add expense" };
export const instant = false;

export default async function NewExpensePage() {
  const owner = await ownerPage();
  return (
    <>
      <BackLink href="/admin/expenses">Expenses</BackLink>
      <PageHeader title="Add expense" description="It gets its own number when you save it. The amount cannot be changed later; a mistake is voided and entered again." />
      <ExpenseForm partners={await activePartners(owner)} today={toLocalDate()} />
    </>
  );
}
