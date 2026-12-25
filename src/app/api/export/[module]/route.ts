import { buildCsv } from "@/modules/backup/csv";
import { ownerDownload } from "@/modules/backup/download";

/** One module as a CSV file, for the owner only. Expenses take the same filter as their list. */
export async function GET(request: Request, ctx: RouteContext<"/api/export/[module]">) {
  const { module: name } = await ctx.params;
  const { searchParams } = new URL(request.url);
  return ownerDownload(name, { mime: "text/csv; charset=utf-8", extension: "csv" }, (owner) =>
    buildCsv(owner, name, searchParams),
  );
}
