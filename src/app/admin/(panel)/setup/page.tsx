import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { getSetupSteps } from "@/modules/business/setup";

export const metadata: Metadata = { title: "Setup guide" };
export const instant = false;

export default async function SetupPage() {
  const owner = await ownerPage();
  const steps = await getSetupSteps(owner);
  const done = steps.filter((s) => s.done).length;
  return (
    <>
      <BackLink href="/admin">Dashboard</BackLink>
      <PageHeader title="Setup guide" description={`${done} of ${steps.length} done. A step is ticked when its details are really there.`} />
      <ol className="divide-y divide-line rounded-panel border border-line bg-white">
        {steps.map((s) => (
          <li key={s.key} className="flex flex-col items-start gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div>
              <h2 className="font-sans text-body font-medium">
                {s.href ? (
                  <Link href={s.href} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
                    {s.title}
                  </Link>
                ) : (
                  s.title
                )}
              </h2>
              <p className="text-charcoal-muted">{s.description}</p>
            </div>
            <StatusPill tone={s.done ? "success" : "pending"}>{s.done ? "Done" : "To do"}</StatusPill>
          </li>
        ))}
      </ol>

    </>
  );
}
