import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import { listTranslationGaps } from "@/modules/translations/queries";

export const metadata: Metadata = { title: "Missing Bengali" };
export const instant = false;

export default async function TranslationsPage() {
  const owner = await ownerPage();
  const groups = await listTranslationGaps(owner);
  const open = groups.filter((g) => g.gaps.length > 0);
  const complete = groups.filter((g) => g.gaps.length === 0 && g.total > 0);
  return (
    <>
      <BackLink href="/admin/settings">Settings</BackLink>
      <PageHeader title="Missing Bengali" description="Texts of yours without a Bengali version. Until you add one, Bengali visitors see the English text." />
      {open.length === 0 ? <EmptyState title="Everything has a Bengali text" /> : null}
      <div className="flex flex-col gap-8">
        {open.map((g) => (
          <section key={g.title}>
            <h2 className="font-display text-h4 text-forest">{g.title}</h2>
            <p className="mb-3 text-charcoal-muted">
              {g.gaps.length} of {g.total} not complete
            </p>
            <ul className="divide-y divide-line rounded-panel border border-line bg-white">
              {g.gaps.map((gap) => (
                <li key={gap.id} className="flex flex-col px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                  {gap.href ? (
                    <Link href={gap.href} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
                      {gap.name}
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-11 items-center font-medium">{gap.name}</span>
                  )}
                  <span className="text-charcoal-muted">{gap.missing.join(", ")}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {complete.length > 0 && open.length > 0 ? (
        <p className="mt-8 max-w-measure text-charcoal-muted">Complete: {complete.map((g) => g.title).join(", ")}.</p>
      ) : null}
    </>
  );
}
