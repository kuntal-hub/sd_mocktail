import { ownerDownload } from "@/modules/backup/download";
import { backupLines } from "@/modules/backup/queries";

/** All business data in one file, without passwords, two-step secrets or private links (SEC-07). */
export async function GET() {
  return ownerDownload("backup", { mime: "application/x-ndjson; charset=utf-8", extension: "jsonl" }, async (owner) => {
    const lines = backupLines("download", owner.businessId);
    const encoder = new TextEncoder();
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { done, value } = await lines.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(value));
      },
      async cancel() {
        await lines.return(undefined);
      },
    });
  });
}
