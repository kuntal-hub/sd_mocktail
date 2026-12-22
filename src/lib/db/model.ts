import { model, models, type Model, type Schema } from "mongoose";

/**
 * Registers a model once per process (hot reload and serverless reuse the same module cache) and
 * types it with the full document shape: the schema's own fields plus those the base plugin adds,
 * which Mongoose's schema inference cannot see.
 *
 *   export type ThingDoc = InferSchemaType<typeof thingSchema> & BaseFields;
 *   export const Thing = defineModel<ThingDoc>("Thing", thingSchema);
 */
export function defineModel<TDoc>(
  name: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any schema shape; the result is typed by TDoc
  schema: Schema<any, any, any, any, any, any, any, any>,
): Model<TDoc> {
  const existing = models[name] as Model<TDoc> | undefined;
  return existing ?? (model(name, schema) as unknown as Model<TDoc>);
}
