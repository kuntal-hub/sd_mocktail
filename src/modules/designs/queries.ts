import type { Types } from "mongoose";
import type { CardLanguage, InvitationContent, InvitationTemplate, MenuCardContent, MenuTemplate } from "@/core/designs";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { EventPlan, type EventPlanDoc } from "@/modules/events/model";
import { invitationReplyUrl } from "@/modules/guests/queries";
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
  replyEventId: string | null;
  /** where guests answer, while that link works; it stands on the card with its QR code */
  replyUrl: string | null;
};
/** What a design is to its customer and to anyone with its link; it names nobody but the people on the card. */
export type Design = MenuDesign | InvitationDesign;

type WithLink = Pick<EventPlanDoc, "_id" | "replyLink">;

function toDesign(row: SavedDesignDoc, events: WithLink[]): Design {
  const event = row.eventId && events.find((e) => e._id.equals(row.eventId!));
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
        replyEventId: event ? event._id.toHexString() : null,
        replyUrl: event ? invitationReplyUrl(event, row.language === "en" ? "en" : "bn") : null,
      };
}

async function toDesigns(ctx: BusinessContext, rows: SavedDesignDoc[]): Promise<Design[]> {
  const ids = rows.flatMap((r) => r.eventId ?? []);
  const events = ids.length > 0 ? await scoped(EventPlan, ctx).find({ _id: { $in: ids }, status: { $ne: "archived" } }) : [];
  return rows.map((row) => toDesign(row, events));
}

/** The customer's own design, or null: someone else's is simply not there (SEC-02). */
export async function getOwnDesign(ctx: BusinessContext, customerId: Types.ObjectId, id: Types.ObjectId): Promise<Design | null> {
  await connectDb();
  const row = await scoped(SavedDesign, ctx).findOne({ _id: id, customerId, archivedAt: null });
  return row ? (await toDesigns(ctx, [row]))[0]! : null;
}

export async function listDesigns(ctx: BusinessContext, customerId: Types.ObjectId): Promise<Design[]> {
  await connectDb();
  const rows = await scoped(SavedDesign, ctx).find({ customerId, archivedAt: null }).sort({ updatedAt: -1, _id: -1 }).limit(100);
  return toDesigns(ctx, rows);
}

/** For someone who holds a working private link to exactly this design. */
export async function getSharedDesign(
  ctx: BusinessContext,
  id: Types.ObjectId,
): Promise<{ design: Design; customerId: Types.ObjectId } | null> {
  await connectDb();
  const row = await scoped(SavedDesign, ctx).findOne({ _id: id, archivedAt: null });
  return row ? { design: (await toDesigns(ctx, [row]))[0]!, customerId: row.customerId } : null;
}
