import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { CustomerDecisions } from "@/modules/customers/components/admin/customer-decisions";
import { CustomerForm } from "@/modules/customers/components/admin/customer-form";
import { type CustomerRecord, getCustomerRecord } from "@/modules/customers/queries";

export const metadata: Metadata = { title: "Customer" };
export const instant = false;

const SOURCES = {
  self: "Registered on the website",
  owner: "Added by you",
  quick_quote: "Came from a quick quote",
  contact: "Came from the contact form",
} as const;

function accountText({ registered, blockedAt, email }: CustomerRecord): string {
  if (blockedAt) return registered ? "They cannot sign in while they are blocked." : "No login yet.";
  if (registered) return "They can sign in on the website.";
  return email ? "No login yet. They can register with the email below." : "No login yet.";
}

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const owner = await ownerPage();
  const customer = await getCustomerRecord(owner, (await params).id);
  if (!customer) notFound();
  return (
    <>
      <BackLink href="/admin/customers">Customers</BackLink>
      <PageHeader
        title={customer.name}
        description={`${SOURCES[customer.source]} on ${formatDate(customer.createdAt, "en")}.`}
      />
      {customer.anonymized ? (
        <p className="max-w-measure rounded-crisp bg-ivory-deep px-4 py-3">
          Their personal details were removed on {formatDate(customer.anonymized, "en")}. This record stays so that past
          bookings and payments still add up.
        </p>
      ) : (
        <>
          <PanelSection
            title="Account"
            description={accountText(customer)}
          >
            <div className="flex flex-col gap-4">
              {customer.blockedAt ? (
                <div className="flex flex-col gap-1">
                  <StatusPill tone="danger">Blocked since {formatDate(customer.blockedAt, "en")}</StatusPill>
                  {customer.blockedReason ? <p className="wrap-anywhere">Reason: {customer.blockedReason}</p> : null}
                </div>
              ) : null}
              {customer.deletionRequestedAt ? (
                <p className="rounded-crisp bg-warning-bg px-4 py-3 text-warning">
                  They asked on {formatDate(customer.deletionRequestedAt, "en")} to have their account deleted. Use “Remove
                  personal details” to do it.
                </p>
              ) : null}
              <CustomerDecisions id={customer.id} name={customer.name} blocked={customer.blockedAt !== null} />
            </div>
          </PanelSection>
          <PanelSection title="Details" description="The phone number is typed by the customer and is not verified.">
            <CustomerForm customer={customer} />
          </PanelSection>
          <PanelSection title="Saved addresses">
            {customer.addresses.length === 0 ? (
              <p className="text-charcoal-muted">None saved.</p>
            ) : (
              <ul className="divide-y divide-line rounded-panel border border-line bg-white">
                {customer.addresses.map((a) => (
                  <li key={a.id} className="p-4">
                    <h3 className="font-medium wrap-anywhere">{a.label}</h3>
                    <p className="wrap-anywhere text-charcoal-muted">
                      {[a.line1, a.line2, a.area, `${a.city} ${a.pin}`.trim()].filter(Boolean).join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>
        </>
      )}
    </>
  );
}
