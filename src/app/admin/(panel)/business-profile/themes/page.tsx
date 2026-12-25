import type { Metadata } from "next";
import Link from "next/link";
import { BusinessTabs } from "@/components/admin/business-tabs";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import { MoveTheme } from "@/modules/themes/components/admin/move-buttons";
import { listThemes } from "@/modules/themes/queries";

export const metadata: Metadata = { title: "Themes" };
export const instant = false;

export default async function ThemesPage() {
  const owner = await ownerPage();
  const themes = await listThemes(owner);
  return (
    <>
      <PageHeader title="Themes" description="Collections of ideas on the website. Photos join a theme when you tag them in the gallery." />
      <BusinessTabs current="themes" />
      {themes.length === 0 ? (
        <EmptyState title="No themes yet" description="Run “pnpm seed” once to add the six starting collections." />
      ) : (
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {themes.map((theme, i) => (
            <li key={theme.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4">
              <div className="flex min-w-0 flex-col gap-1">
                <Link href={`/admin/business-profile/themes/${theme.id}`} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
                  {theme.name}
                </Link>
                <span className="flex gap-1" aria-hidden="true">
                  {theme.palette.map((hex) => (
                    <span key={hex} className="size-6 rounded-pill border border-line" style={{ backgroundColor: hex }} />
                  ))}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill tone={theme.active ? "success" : "neutral"}>{theme.active ? "On the website" : "Hidden"}</StatusPill>
                <MoveTheme id={theme.id} name={theme.name} first={i === 0} last={i === themes.length - 1} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
