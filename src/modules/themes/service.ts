import type { Types } from "mongoose";
import { notFound } from "@/core/errors";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { recordAudit } from "@/modules/system/service";
import { Theme } from "./model";
import type { ThemeInput } from "./schema";
import { THEMES } from "./seed";

type OwnerContext = BusinessContext & { userId: Types.ObjectId };

/** Adds the six collections that are not there yet; never changes one the owner may have edited. */
export async function ensureThemes(ctx: BusinessContext): Promise<number> {
  await connectDb();
  let added = 0;
  for (const [order, theme] of THEMES.entries()) {
    const result = await Theme.updateOne(
      { businessId: ctx.businessId, slug: theme.slug },
      { $setOnInsert: { ...theme, businessId: ctx.businessId, order } },
      { upsert: true, runValidators: true },
    );
    added += result.upsertedCount;
  }
  return added;
}

const audit = (owner: OwnerContext, action: string, id: string, after: Record<string, unknown>, before: Record<string, unknown> | null = null) =>
  recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "content", action, entity: "theme", entityId: id, before, after });

export async function saveTheme(owner: OwnerContext, input: ThemeInput): Promise<void> {
  const line = (v: string) => cleanText(v, { maxLength: 100 });
  const text = (v: string) => cleanText(v, { multiline: true, maxLength: 1500 });
  await withTransaction(async () => {
    const saved = await updateVersioned(Theme, owner, input.id, input.version, {
      $set: {
        name: { en: line(input.nameEn), bn: line(input.nameBn) },
        story: { en: text(input.storyEn), bn: text(input.storyBn) },
        palette: input.palette.map((c) => ({ name: { en: line(c.nameEn), bn: line(c.nameBn) }, hex: c.hex })),
        decorIdeas: input.ideas.filter((i) => i.en).map((i) => ({ area: i.area, text: { en: text(i.en), bn: text(i.bn) } })),
        matchingCategories: input.categories,
        active: input.active,
      },
    });
    await audit(owner, "theme.saved", input.id, { name: saved.name, active: saved.active });
  });
}

/** Moves a collection one place up or down. */
export async function moveTheme(owner: OwnerContext, id: string, direction: "up" | "down"): Promise<void> {
  await withTransaction(async () => {
    const rows = await Theme.find({ businessId: owner.businessId, archivedAt: null }, { order: 1 }).sort({ order: 1 }).lean();
    const from = rows.findIndex((r) => r._id.toHexString() === id);
    if (from < 0) throw notFound();
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    [next[from], next[to]] = [next[to]!, next[from]!];
    for (const [order, row] of next.entries()) {
      if (row.order !== order) await Theme.updateOne({ _id: row._id }, { $set: { order }, $inc: { version: 1 } });
    }
    await audit(owner, "theme.moved", id, { position: to + 1 }, { position: from + 1 });
  });
}
