/**
 * pnpm assets:import
 *
 * Brings the photos and videos in assets/ into the gallery, unpublished (§6, D-064): turned the right
 * way up, without GPS or other personal details, in fast sizes. A file that is in the gallery already is
 * skipped, also after it was renamed or moved. The owner reviews and publishes in the owner panel.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { loadEnvFiles } from "./lib/load-env";
import type { BusinessContext } from "../src/lib/db/scoped";
import type { BudgetRange, GuestRange } from "../src/modules/gallery/constants";

export interface ImportReport {
  added: string[];
  skipped: string[];
  failed: { file: string; why: string }[];
  /** things to know that stopped nothing, such as a theme name that does not exist */
  notes: string[];
}

/** Folder → tags. `event-photos/<event>` is handled apart: its second folder is the event type. */
const FOLDERS: Record<string, { categories?: string[]; featured?: boolean }> = {
  "event-photos": {},
  catering: { categories: ["catering"] },
  food: { categories: ["catering"] },
  decoration: { categories: ["decoration"] },
  photography: { categories: ["photography-videography"] },
  mocktail: { categories: ["mocktail-beverage"] },
  hero: { featured: true },
  videos: {},
};
const ELSEWHERE: Record<string, string> = {
  team: "Photos in team/ are not gallery photos. Add them to each person under Business profile, Website texts, Our team.",
  brand: "Files in brand/ are not gallery photos. Upload the logo under Business profile.",
};
const MAX_BYTES = 100_000_000;

const eventInfo = z.object({
  title: z.object({ en: z.string().optional(), bn: z.string().optional() }).optional(),
  date: z.iso.date().optional(),
  guestCount: z.number().int().positive().optional(),
  services: z.array(z.string()).optional(),
  theme: z.string().optional(),
  budgetRange: z.string().optional(),
  consent: z.boolean().optional(),
});
type EventInfo = z.infer<typeof eventInfo>;

export async function importAssets(ctx: BusinessContext, root: string): Promise<ImportReport> {
  const { AppError } = await import("../src/core/errors");
  const { isHeif, sniffType } = await import("../src/core/media");
  const { createGalleryItem, tagsFromSlugs } = await import("../src/modules/gallery/service");
  const { findImportedHashes } = await import("../src/modules/gallery/queries");
  const { hashOf, storePicture, storeVideo } = await import("../src/modules/media/service");
  const { listPublicCategories } = await import("../src/modules/catalog/queries");
  const { listPublicThemes } = await import("../src/modules/themes/queries");
  const [categories, themes] = await Promise.all([listPublicCategories(ctx), listPublicThemes(ctx)]);
  const report: ImportReport = { added: [], skipped: [], failed: [], notes: [] };
  const note = (text: string) => void (report.notes.includes(text) || report.notes.push(text));
  const slugOf = (list: { slug: string; name: { en: string; bn: string } }[], word: string) => {
    const w = word.trim().toLowerCase();
    // "mocktail" means mocktail-beverage, and "Royal gold" is a kind of Royal.
    return (
      list.find((x) => [x.slug, x.name.en.toLowerCase(), x.name.bn].includes(w)) ??
      list.find((x) => x.slug.startsWith(`${w}-`) || w.startsWith(`${x.name.en.toLowerCase()} `))
    )?.slug;
  };
  const owner = { ...ctx, userId: null, ownerKind: "business" as const, ownerId: ctx.businessId };

  for (const file of await files(root)) {
    const parts = file.split("/");
    const top = parts[0]!;
    if (ELSEWHERE[top]) {
      note(ELSEWHERE[top]);
      continue;
    }
    const folder = FOLDERS[top];
    if (!folder || parts.length < 2) {
      report.failed.push({ file, why: "Put it into one of the folders listed in assets/README.md." });
      continue;
    }
    try {
      const full = path.join(root, file);
      if ((await stat(full)).size > MAX_BYTES) throw new Problem("Larger than 100 MB. Make it smaller, or put the video on YouTube and add its link in the gallery.");
      const original = new Uint8Array(await readFile(full));
      const contentHash = hashOf(original);
      if ((await findImportedHashes(ctx, [contentHash])).size > 0) {
        report.skipped.push(file);
        continue;
      }
      const type = sniffType(original);
      const video = type === "video/mp4" || type === "video/webm";
      if (!video && !type?.startsWith("image/") && !isHeif(original)) throw new Problem("Not a photo or video this website can use. Photos: JPEG, PNG, WebP or HEIC. Videos: MP4 or WebM.");

      const info = await readInfo(root, path.posix.dirname(file));
      if (typeof info === "string") note(info);
      const details: EventInfo = info && typeof info === "object" ? info : {};
      const services = (details.services ?? []).flatMap((s) => slugOf(categories, s) ?? (note(`${path.posix.dirname(file)}/info.json: there is no service called "${s}".`), []));
      const theme = details.theme ? slugOf(themes, details.theme) : undefined;
      if (details.theme && !theme) note(`${path.posix.dirname(file)}/info.json: there is no theme called "${details.theme}".`);

      const asset = video
        ? await storeVideo(owner, original, { name: parts.at(-1)!, contentType: type })
        : await storePicture(owner, isHeif(original) ? await fromHeic(original) : original, { name: parts.at(-1)! });
      await createGalleryItem(
        { ...ctx, userId: null },
        {
          kind: video ? "video" : "image",
          source: "import",
          mediaAssetId: asset._id,
          contentHash,
          sourcePath: file,
          title: { en: details.title?.en?.slice(0, 150) ?? "", bn: details.title?.bn?.slice(0, 150) ?? "" },
          eventDate: details.date ?? null,
          guestRange: guestRange(details.guestCount),
          budgetRange: budgetRange(details.budgetRange),
          featured: folder.featured ?? false,
          consent: details.consent ?? false,
          consentNote: details.consent ? "Stated in info.json" : null,
          ...(await tagsFromSlugs(ctx, {
            eventType: top === "event-photos" ? parts[1]! : null,
            categories: [...new Set([...(folder.categories ?? []), ...services])],
            theme: theme ?? null,
          })),
        },
      );
      report.added.push(file);
    } catch (error) {
      const damaged = error instanceof AppError && error.code === "VALIDATION";
      report.failed.push({ file, why: damaged ? "It could not be read. The file may be damaged." : error instanceof Error ? error.message : String(error) });
    }
  }
  return report;
}

/** An explanation the owner can act on. */
class Problem extends Error {}

/** Photos and videos under the folder, with "/" between the parts, in a steady order. */
async function files(root: string): Promise<string[]> {
  const all = await readdir(root, { recursive: true, withFileTypes: true });
  return all
    .filter((e) => e.isFile() && !e.name.startsWith(".") && !["readme.md", "info.json", "thumbs.db", "desktop.ini"].includes(e.name.toLowerCase()))
    .map((e) => path.relative(root, path.join(e.parentPath, e.name)).replaceAll("\\", "/"))
    .sort();
}

/** iPhone photos (HEVC). libheif turns them upright; whatever it cannot read is listed for the owner. */
async function fromHeic(original: Uint8Array): Promise<Uint8Array> {
  const brand = String.fromCharCode(...original.slice(8, 12));
  if (brand === "avif" || brand === "avis") return original; // sharp reads AVIF itself
  const { default: convert } = await import("heic-convert");
  try {
    return new Uint8Array(await convert({ buffer: original, format: "JPEG", quality: 0.95 }));
  } catch {
    throw new Problem("This HEIC photo needs converting. Open it on the phone or computer, export it as JPEG and put the JPEG here.");
  }
}

/** The event's info.json next to the file; a text explains why it could not be used. */
async function readInfo(root: string, folder: string): Promise<EventInfo | string | null> {
  const text = await readFile(path.join(root, folder, "info.json"), "utf8").catch(() => null);
  if (text === null) return null;
  try {
    return eventInfo.parse(JSON.parse(text.replace(/^\uFEFF/, "")));
  } catch {
    return `${folder}/info.json could not be used. Compare it with the example in assets/README.md.`;
  }
}

function guestRange(guests: number | undefined): GuestRange | null {
  if (!guests) return null;
  return guests < 100 ? "under-100" : guests <= 250 ? "100-250" : guests <= 500 ? "250-500" : "over-500";
}

/** "3-5 lakh", "under 1 lakh", "over 10 lakh" → the fixed choices; anything else is left empty. */
function budgetRange(text: string | undefined): BudgetRange | null {
  const t = (text ?? "").toLowerCase().replace(/[₹\s]|lakhs?|l$/g, "").replace(/to|–/g, "-");
  const known: Record<string, BudgetRange> = { under1: "under-1l", "under-1": "under-1l", "1-3": "1-3l", "3-5": "3-5l", "5-10": "5-10l", over10: "over-10l", "over-10": "over-10l" };
  return known[t] ?? null;
}

async function main(): Promise<void> {
  loadEnvFiles();
  const { getBusinessContext } = await import("../src/modules/business/queries");
  const { disconnectDb } = await import("../src/lib/db/mongoose");
  try {
    const report = await importAssets(await getBusinessContext(), "assets");
    const say = (title: string, lines: string[]) => lines.length > 0 && console.log(`\n${title}\n${lines.map((l) => `  ${l}`).join("\n")}`);
    say("Added to the gallery, not published yet:", report.added);
    say("Already in the gallery, skipped:", report.skipped);
    say("Not added:", report.failed.map((f) => `${f.file}: ${f.why}`));
    say("Please note:", report.notes);
    console.log(`\n${report.added.length} added, ${report.skipped.length} skipped, ${report.failed.length} not added.`);
    if (report.added.length > 0) console.log("Next: open Gallery in the owner panel, check the photos and publish the ones you want to show.");
  } finally {
    await disconnectDb();
  }
}

if (process.argv[1]?.endsWith("import-assets.ts")) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
