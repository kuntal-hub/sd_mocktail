import type { Types } from "mongoose";
import type { CardLanguage, InvitationContent, InvitationTemplate, MenuCardContent, MenuTemplate } from "@/core/designs";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { SavedDesign, type SavedDesignDoc } from "./model";

interface DesignBase {
  id: string;
  language: CardLanguage;
  colorSet: number;
  version: number;
  updatedAt: string;
}
export type MenuDesign = DesignBase & { kind: "menu_card"; template: MenuTemplate; content: MenuCardContent };
export type InvitationDesign = DesignBase & {
  kind: "invitation";
  template: InvitationTemplate;
  content: InvitationContent;
  photoId: string | null;
};
/** What a design is to its customer and to anyone with its link; it names nobody but the people on the card. */
export type Design = MenuDesign | InvitationDesign;

function toDesign(row: SavedDesignDoc): Design {
  const base = {
    id: row._id.toHexString(),
    language: row.language,
    colorSet: row.colorSet,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
  // `data` and `templateKey` were checked together with `kind` by designForm when they were saved.
  return row.kind === "menu_card"
    ? { ...base, kind: row.kind, template: row.templateKey as MenuTemplate, content: row.data as MenuCardContent }
    : {
        ...base,
        kind: row.kind,
        template: row.templateKey as InvitationTemplate,
        content: row.data as InvitationContent,
        photoId: row.photoAssetId?.toHexString() ?? null,
      };
}

/** The customer's own design, or null: someone else's is simply not there (SEC-02). */
export async function getOwnDesign(ctx: BusinessContext, customerId: Types.ObjectId, id: Types.ObjectId): Promise<Design | null> {
  await connectDb();
  const row = await scoped(SavedDesign, ctx).findOne({ _id: id, customerId, archivedAt: null });
  return row ? toDesign(row) : null;
}

export async function listDesigns(ctx: BusinessContext, customerId: Types.ObjectId): Promise<Design[]> {
  await connectDb();
  const rows = await scoped(SavedDesign, ctx).find({ customerId, archivedAt: null }).sort({ updatedAt: -1, _id: -1 }).limit(100);
  return rows.map(toDesign);
}

/** For someone who holds a working private link to exactly this design. */
export async function getSharedDesign(
  ctx: BusinessContext,
  id: Types.ObjectId,
): Promise<{ design: Design; customerId: Types.ObjectId } | null> {
  await connectDb();
  const row = await scoped(SavedDesign, ctx).findOne({ _id: id, archivedAt: null });
  return row ? { design: toDesign(row), customerId: row.customerId } : null;
}
