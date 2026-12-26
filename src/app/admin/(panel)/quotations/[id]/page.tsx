import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatDateTime } from "@/core/dates";
import { formatBp, formatINR } from "@/core/money";
import { estimatedMargin, isCancelled } from "@/core/finance";
import { ownerPage } from "@/lib/auth/page-guards";
import { getTranslator } from "@/lib/i18n/translator";
import { getBrand } from "@/modules/business/queries";
import { Builder } from "@/modules/quotations/components/admin/builder";
import { PickBooking, StartQuotation, WriteDownAnswer } from "@/modules/quotations/components/admin/owner-buttons";
import { RevisionPill } from "@/modules/quotations/components/admin/revision-pill";
import { QuotationSheet } from "@/modules/quotations/components/sheet";
import { OwnerShare } from "@/modules/quotations/components/admin/owner-share";
import { REVISION_KIND_LABELS } from "@/modules/quotations/labels";
import { quotationPrintPath } from "@/modules/quotations/paths";
import { type CustomerQuotation, findQuoteChoices, getQuotation, listMyQuotationLinks, listQuotableCases, listRevisions, type QuotationRecord } from "@/modules/quotations/queries";

export const metadata: Metadata = { title: "Quotation" };
export const instant = false;

export default async function QuotationPage({ params }: PageProps<"/admin/quotations/[id]">) {
  const owner = await ownerPage();
  const quotation = await getQuotation(owner, (await params).id);
  if (!quotation) notFound();
  const { booking } = quotation;
  return (
    <>
      <BackLink href={`/admin/bookings/${booking.id}`}>{booking.number}</BackLink>
      <PageHeader
        title={`${quotation.number}, ${quotation.customer}`}
        description={`${REVISION_KIND_LABELS[quotation.kind]}. ${booking.event}, ${booking.eventDate ? formatDate(booking.eventDate, "en", "full") : "date not fixed"}${booking.place ? `, ${booking.place}` : ""}.`}
      />
      {quotation.preview ? (
        <>
          {quotation.asked ? (
            <div className="mb-8 max-w-3xl rounded-panel bg-warning-bg p-4">
              <h2 className="font-medium">What they asked for</h2>
              <p className="whitespace-pre-line wrap-anywhere">{quotation.asked}</p>
            </div>
          ) : null}
          <Builder quotation={quotation} choices={await findQuoteChoices(owner, quotation.input.packageId)} first={quotation.preview} />
        </>
      ) : (
        <SentQuotation quotation={quotation} owner={owner} />
      )}
    </>
  );
}

/** What was sent, with the owner's own figures beside it. Nothing here can be edited (QT-03). */
async function SentQuotation({ quotation, owner }: { quotation: QuotationRecord; owner: Awaited<ReturnType<typeof ownerPage>> }) {
  const { booking, document, sentCosts, answer, status } = quotation;
  const [links, revisions, brand, others, t, pricing] = await Promise.all([
    listMyQuotationLinks(owner, quotation.id),
    listRevisions(owner, booking.id),
    getBrand(owner),
    listQuotableCases(owner),
    getTranslator("en", "quotation"),
    getTranslator("en", "pricing"),
  ]);
  const margin = document && sentCosts ? estimatedMargin(document.totals, sentCosts.knownPaise) : null;
  const newest = revisions.find((r) => r.status !== "discarded");
  const isNewest = newest?.id === quotation.id;
  const draft = revisions.find((r) => r.status === "draft");
  const open = !isCancelled(booking.status) && booking.status !== "COMPLETED";
  return (
    <>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <RevisionPill status={status} />
        <p className="text-charcoal-muted">
          {quotation.sentAt ? `Sent ${formatDateTime(new Date(quotation.sentAt), "en")}. ` : ""}
          {quotation.viewedAt ? `Opened by the customer ${formatDateTime(new Date(quotation.viewedAt), "en")}.` : quotation.customerRegistered ? "Not opened by the customer yet." : ""}
        </p>
      </div>
      <PanelSection
        title="Give it to them"
        description={quotation.customerRegistered ? "They can also read it in their account." : "They have no account, so send them the private link or a PDF."}
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="secondary" size="sm">
              <a href={quotationPrintPath(quotation.id)} target="_blank" rel="noreferrer">
                Print or save as PDF
              </a>
            </Button>
            <Button asChild variant="quiet" size="sm">
              <a href={`${quotationPrintPath(quotation.id)}?lang=${quotation.locale === "bn" ? "en" : "bn"}`} target="_blank" rel="noreferrer">
                See it in {quotation.locale === "bn" ? "English" : "Bengali"}
              </a>
            </Button>
          </div>
          <OwnerShare revisionId={quotation.id} number={quotation.number} business={document?.business.name[quotation.locale] || document?.business.name.en || ""} links={links} />
        </div>
      </PanelSection>
      {answer ? (
        <PanelSection title="Their answer">
          <p className="whitespace-pre-line">{answer.text || "They wrote no message."}</p>
          <p className="text-small text-charcoal-muted">
            {formatDateTime(new Date(answer.at), "en")}
            {answer.toldToOwner ? ", written down by you" : ""}
          </p>
        </PanelSection>
      ) : null}
      {open && status === "sent" && isNewest ? (
        <PanelSection title="They told you their answer?" description="Customers with an account answer in the app. For everyone else, write it down here.">
          <WriteDownAnswer revisionId={quotation.id} customer={quotation.customer} isChange={quotation.kind === "change_order"} />
        </PanelSection>
      ) : null}
      {open ? (
        <PanelSection
          title="Another price?"
          description={
            status === "expired" ? "This one has expired. A new revision is priced with today’s rates." : "This one stays as it is. A new revision starts with the same content."
          }
        >
          {draft ? (
            <Button asChild variant="secondary">
              <Link href={`/admin/quotations/${draft.id}`}>Open the draft {draft.number}</Link>
            </Button>
          ) : (
            <StartQuotation bookingId={booking.id} variant="secondary">
              Make a new revision
            </StartQuotation>
          )}
        </PanelSection>
      ) : null}
      {sentCosts && document ? (
        <PanelSection title="Your figures" description="Only you see these. Costs are those of the day you sent it.">
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a table that scrolls sideways must be reachable by keyboard */}
          <div tabIndex={0} role="region" aria-label="Your figures" className="overflow-x-auto rounded-panel border border-line bg-white">
            <table className="w-full min-w-md text-left tabular-nums">
              <thead className="border-b border-line text-small text-charcoal-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Line</th>
                  <th className="px-4 py-2 text-right font-medium">Price</th>
                  <th className="px-4 py-2 text-right font-medium">Cost</th>
                  <th className="px-4 py-2 text-right font-medium">Leaves</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sentCosts.lines.map((l) => (
                  <tr key={l.id} className="align-top">
                    <th scope="row" className="px-4 py-2 font-normal">
                      {l.label}
                      {l.own ? " (your price)" : ""}
                      {l.note ? <span className="block text-small text-charcoal-muted">{l.note}</span> : null}
                    </th>
                    <td className="px-4 py-2 text-right">{formatINR(l.amountPaise)}</td>
                    <td className="px-4 py-2 text-right">{l.costPaise === null ? "Not known" : formatINR(l.costPaise)}</td>
                    <td className="px-4 py-2 text-right">{l.costPaise === null ? "" : formatINR(l.amountPaise - l.costPaise)}</td>
                  </tr>
                ))}
              </tbody>
              {margin ? (
                <tfoot className="border-t-2 border-forest font-medium">
                  <tr>
                    <th scope="row" className="px-4 py-2">
                      {sentCosts.complete ? "After discount and tax" : "After discount and tax, at most"}
                    </th>
                    <td className="px-4 py-2 text-right">{formatINR(document.totals.totalPaise)}</td>
                    <td className="px-4 py-2 text-right">{formatINR(sentCosts.knownPaise)}</td>
                    <td className="px-4 py-2 text-right">
                      {formatINR(margin.marginPaise)}
                      {margin.marginBp !== null ? ` (${formatBp(margin.marginBp)})` : ""}
                    </td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        </PanelSection>
      ) : null}
      {document ? (
        <section className="border-t border-line py-8">
          <h2 className="mb-4 font-display text-h4 text-forest">What the customer reads</h2>
          <QuotationSheet
            quotation={quotation as CustomerQuotation}
            locale="en"
            t={t}
            pricing={pricing}
            logo={brand.logo}
            className="max-w-3xl rounded-panel border border-line p-5 md:p-8"
          />
        </section>
      ) : null}
      <PanelSection title="All revisions">
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {revisions.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
              {r.id === quotation.id ? (
                <span className="font-medium tabular-nums">{r.number}</span>
              ) : (
                <Link href={`/admin/quotations/${r.id}`} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4 tabular-nums">
                  {r.number}
                </Link>
              )}
              <span className="flex flex-wrap items-center gap-3 tabular-nums">
                {r.totalPaise === null ? "" : formatINR(r.totalPaise)} <RevisionPill status={r.status} />
              </span>
            </li>
          ))}
        </ul>
      </PanelSection>
      {others.some((b) => b.id !== booking.id) ? (
        <PanelSection title="Use it for someone else" description="Copies the content as a draft for another booking. Guests and place come from that booking.">
          <PickBooking bookings={others.filter((b) => b.id !== booking.id)} revisionId={quotation.id} label="For which booking" button="Copy to this booking" />
        </PanelSection>
      ) : null}
    </>
  );
}
