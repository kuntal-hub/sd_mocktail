import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin, l10nField } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";
import { BUDGET_RANGES, GALLERY_KINDS, GUEST_RANGES } from "./constants";

/**
 * galleryItems (DATA-MODEL §9). An item is published only with the family's consent and the owner's
 * word that it shows a real event of this business (GAL-04). Sample pictures are isDemo (D-091).
 */
const galleryItemSchema = new Schema(
  {
    kind: { type: String, enum: GALLERY_KINDS, required: true },
    mediaAssetId: { type: Schema.Types.ObjectId, ref: "MediaAsset", default: null },
    youtubeId: { type: String, default: null, match: /^[\w-]{11}$/ },
    title: { ...l10nField() },
    caption: { ...l10nField() },
    eventTypeId: { type: Schema.Types.ObjectId, ref: "EventType", default: null },
    categoryIds: { type: [{ type: Schema.Types.ObjectId, ref: "ServiceCategory" }], default: [] },
    themeId: { type: Schema.Types.ObjectId, ref: "Theme", default: null },
    budgetRange: { type: String, enum: [...BUDGET_RANGES, null], default: null },
    guestRange: { type: String, enum: [...GUEST_RANGES, null], default: null },
    /** Private: helps the owner find an event; visitors never see the date of someone's wedding. */
    eventDate: { type: String, default: null },
    featured: { type: Boolean, default: false },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", default: null },
    consent: { type: Boolean, default: false },
    consentNote: { type: String, default: null },
    realEventConfirmedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    realEventConfirmedAt: { type: Date, default: null },
    status: { type: String, enum: ["unpublished", "published"], required: true, default: "unpublished" },
    publishedAt: { type: Date, default: null },
    /** Smaller first; a new item goes to the front. */
    order: { type: Number, required: true, default: 0 },
    source: { type: String, enum: ["import", "upload", "link", "sample"], required: true },
    contentHash: { type: String, default: null },
    sourcePath: { type: String, default: null },
  },
  { collection: "galleryItems" },
);
galleryItemSchema.plugin(basePlugin);
galleryItemSchema.index({ businessId: 1, status: 1, order: 1, _id: 1 });
galleryItemSchema.index({ businessId: 1, order: 1, _id: 1 });
galleryItemSchema.index(
  { businessId: 1, contentHash: 1 },
  { unique: true, partialFilterExpression: { contentHash: { $type: "string" } } },
);

export type GalleryItemDoc = InferSchemaType<typeof galleryItemSchema> & BaseFields;
export const GalleryItem = defineModel<GalleryItemDoc>("GalleryItem", galleryItemSchema);
