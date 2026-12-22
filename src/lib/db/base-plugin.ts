import { Schema, type Types } from "mongoose";

/**
 * Common fields for every business collection (DATA-MODEL "Conventions", ENT-16):
 * businessId, createdAt/updatedAt (UTC), createdBy, version (IMP-15), archivedAt (§19.3), isDemo (D-024).
 *
 * Usage:
 *   const schema = new Schema({ ... }, { collection: "things" });
 *   schema.plugin(basePlugin);
 *   export type ThingDoc = InferSchemaType<typeof schema> & BaseFields;
 */
export interface AppendOnlyBaseFields {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  createdBy: Types.ObjectId | null;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BaseFields extends AppendOnlyBaseFields {
  version: number;
  archivedAt: Date | null;
}

export interface BasePluginOptions {
  /** Append-only collections (auditLogs, statusHistory, …) have no archive and no version, and reject updates. */
  appendOnly?: boolean;
}

const UPDATE_AND_DELETE_OPS = [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
] as const;

export function basePlugin(schema: Schema, options: BasePluginOptions = {}): void {
  schema.add({
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, immutable: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null, immutable: true },
    isDemo: { type: Boolean, default: false, immutable: true },
  });

  if (!options.appendOnly) {
    schema.add({
      version: { type: Number, default: 0, min: 0 },
      archivedAt: { type: Date, default: null },
    });
  }

  schema.set("timestamps", true);
  schema.set("strict", "throw");
  schema.set("minimize", false);

  if (options.appendOnly) {
    const name = String(schema.get("collection") ?? "this collection");
    for (const op of UPDATE_AND_DELETE_OPS) {
      schema.pre(op, function rejectAppendOnly() {
        throw new Error(`${name} is append-only`);
      });
    }
  }
}

/** Paise fields: a safe integer, never a float (D-014). `null` is allowed where a price may be missing. */
export function paiseField(options: { required?: boolean; nullable?: boolean } = {}) {
  return {
    type: Number,
    required: options.required ?? false,
    ...(options.nullable ? { default: null } : {}),
    validate: {
      validator: (v: unknown) => v === null || v === undefined || Number.isSafeInteger(v),
      message: "amount must be a whole number of paise",
    },
  };
}

/** Bilingual text `{ en, bn? }`. Bengali falls back to English when shown (§19.5). */
export function l10nField(options: { required?: boolean } = {}) {
  return {
    en: { type: String, required: options.required ?? false, trim: true },
    bn: { type: String, trim: true },
  };
}
