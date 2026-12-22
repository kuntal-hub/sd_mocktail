import type { Model, QueryFilter, Types, UpdateQuery } from "mongoose";
import { conflict, notFound } from "@/core/errors";
import { type BusinessContext, scopeFilter } from "./scoped";

/**
 * Optimistic concurrency for edits (IMP-15, ERR-14). The update applies only if the record still has
 * the version the editor loaded; otherwise CONFLICT ("Someone else changed this"). A record that does
 * not exist in this business is NOT_FOUND (SEC-02). Call only from modules/<name>/service.ts.
 */
export async function updateVersioned<T>(
  model: Model<T>,
  ctx: BusinessContext,
  id: Types.ObjectId | string,
  expectedVersion: number,
  update: UpdateQuery<T>,
): Promise<T> {
  const inc = { ...((update.$inc as Record<string, number> | undefined) ?? {}), version: 1 };
  const filter = scopeFilter<T>(ctx, { _id: id, version: expectedVersion } as QueryFilter<T>);
  const updated = await model
    .findOneAndUpdate(filter, { ...update, $inc: inc } as UpdateQuery<T>, {
      returnDocument: "after",
      runValidators: true,
    })
    .lean<T>();
  if (updated) return updated;
  const exists = await model.exists(scopeFilter<T>(ctx, { _id: id } as QueryFilter<T>));
  throw exists ? conflict() : notFound();
}
