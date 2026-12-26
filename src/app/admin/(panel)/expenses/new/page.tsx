import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { oneParam } from "@/components/admin/list-search";
import { PageHeader } from "@/components/ui/page-header";
import { toLocalDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { bookingChoices } from "@/modules/bookings/queries";
import { ExpenseForm } from "@/modules/expenses/components/admin/expense-form";
import { activePartners } from "@/modules/partnership/queries";

export const metadata: Metadata = { title: "Add expense" };
export const instant = false;

export default async function NewExpensePage({ searchParams }: PageProps<"/admin/expenses/new">) {
  const owner = await ownerPage();
  const asked = oneParam((await searchParams).booking);
  const [partners, bookings] = await Promise.all([activePartners(owner), bookingChoices(owner, asked)]);
  return (
    <>
      <BackLink href="/admin/expenses">Expenses</BackLink>
      <PageHeader title="Add expense" description="It gets its own number when you save it. The amount cannot be changed later; a mistake is voided and entered again." />
      <ExpenseForm partners={partners} bookings={bookings} bookingId={bookings.some((b) => b.id === asked) ? asked : ""} today={toLocalDate()} />
    </>
  );
}
