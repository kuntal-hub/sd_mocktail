import type { Metadata } from "next";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateTime } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { CSV_EXPORTS } from "@/modules/backup/exports";
import { lastAudit } from "@/modules/system/queries";

export const metadata: Metadata = { title: "Backup & Export" };
export const instant = false;

export default async function BackupPage() {
  const owner = await ownerPage();
  const last = await lastAudit(owner, "backup.downloaded");
  return (
    <>
      <PageHeader
        title="Backup & Export"
        description="These files hold customers' details. Keep them in a safe place and do not send them by chat."
      />
      <PanelSection
        title="Backup of everything"
        description="All records in one file, from which this app can be set up again."
      >
        <div className="flex flex-col items-start gap-4">
          <Button asChild>
            <a href="/api/export/backup" download>
              Download backup
            </a>
          </Button>
          <p className="text-charcoal-muted">
            {last ? `Last downloaded on ${formatDateTime(last, "en")}.` : "Not downloaded yet."}
          </p>
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            <li>Passwords and sign-in secrets are not in the file. After a restore, everyone sets a new password.</li>
            <li>Uploaded photos and documents are not in the file. They stay in your file storage.</li>
            <li>A technician puts the file back with the restore command. It cannot be done from this screen.</li>
          </ul>
        </div>
      </PanelSection>
      <PanelSection title="Lists for Excel" description="CSV files. They open in Excel, LibreOffice and Google Sheets.">
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {CSV_EXPORTS.map(({ key, label, text }) => (
            <li key={key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0">
                <h3 className="font-medium">{label}</h3>
                <p className="text-small text-charcoal-muted">{text}</p>
              </div>
              <a
                href={`/api/export/${key}?period=all`}
                download
                aria-label={`Download ${label} as CSV`}
                className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4"
              >
                Download
              </a>
            </li>
          ))}
        </ul>
      </PanelSection>
    </>
  );
}
