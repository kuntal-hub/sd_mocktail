import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, toLocalDate } from "@/core/dates";
import { agreementOn } from "@/core/finance";
import { formatBp } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { AgreementForm, VoidAgreement } from "@/modules/partnership/components/admin/shares";
import { activePartners, type AgreementItem, listAgreements } from "@/modules/partnership/queries";

export const metadata: Metadata = { title: "Profit shares" };
export const instant = false;

export default async function SharesPage() {
  const owner = await ownerPage();
  const [agreements, partners] = await Promise.all([listAgreements(owner), activePartners(owner)]);
  const today = toLocalDate();
  const current = agreementOn(
    agreements.filter((a) => a.status === "active"),
    today,
  );
  return (
    <>
      <BackLink href="/admin/partners">Partners</BackLink>
      <PageHeader
        title="Profit shares"
        description="An agreement is used from its first day until a later one starts. It is never changed: add a new one instead."
      />
      <PanelSection title="Agreements">
        {agreements.length === 0 ? (
          <p className="text-charcoal-muted">None yet.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {agreements.map((a) => (
              <Agreement key={a.id} agreement={a} inForce={a.id === current?.id} later={a.effectiveFrom > today} />
            ))}
          </ul>
        )}
      </PanelSection>
      <PanelSection
        title="Add an agreement"
        description="The shares must add up to exactly 100%. Leave a partner empty who gets no share."
      >
        {partners.length === 0 ? (
          <p className="text-charcoal-muted">Add an active partner first.</p>
        ) : (
          <AgreementForm key={partners.map((p) => p.id).join()} partners={partners} />
        )}
      </PanelSection>
    </>
  );
}

function Agreement({ agreement, inForce, later }: { agreement: AgreementItem; inForce: boolean; later: boolean }) {
  const from = formatDate(agreement.effectiveFrom, "en");
  return (
    <li className="rounded-panel border border-line bg-white p-4">
      <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="font-medium">From {from}</h3>
        {agreement.status === "void" ? (
          <StatusPill tone="danger">Void</StatusPill>
        ) : (
          <span className="flex items-center gap-2">
            {inForce ? <StatusPill tone="success">In force</StatusPill> : null}
            {later ? <StatusPill tone="info">Starts later</StatusPill> : null}
            <VoidAgreement id={agreement.id} from={from} />
          </span>
        )}
      </div>
      <ul className="flex flex-col gap-1.5">
        {agreement.shares.map((s) => (
          <li key={s.partnerId} className="flex justify-between gap-4">
            <span className="wrap-anywhere">{s.name}</span>
            <span className="tabular-nums">{formatBp(s.percentBp)}</span>
          </li>
        ))}
      </ul>
      {agreement.note ? <p className="mt-3 text-small wrap-anywhere text-charcoal-muted">{agreement.note}</p> : null}
      {agreement.voidReason ? (
        <p className="mt-3 text-small wrap-anywhere text-charcoal-muted">Reason: {agreement.voidReason}</p>
      ) : null}
    </li>
  );
}
