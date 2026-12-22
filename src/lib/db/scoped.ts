import type { Model, QueryFilter, Types } from "mongoose";
import { currentAppEnv } from "@/lib/env";

/**
 * Every query on a business collection goes through scoped() (FUT-02): it adds the business and,
 * in production, hides development seed data (D-024, HON-06).
 */
export interface BusinessContext {
  businessId: Types.ObjectId;
}

export interface ScopeOptions {
  /** Include archived records (owner screens that show the archive). */
  includeArchived?: boolean;
}

export function scopeFilter<T>(
  ctx: BusinessContext,
  filter: QueryFilter<T> = {},
  options: ScopeOptions = {},
): QueryFilter<T> {
  const scoped: Record<string, unknown> = { ...filter, businessId: ctx.businessId };
  if (currentAppEnv() === "production") scoped.isDemo = false;
  if (!options.includeArchived && !("archivedAt" in filter)) scoped.archivedAt = null;
  return scoped as QueryFilter<T>;
}

/** Query helpers bound to one business. Reads use lean() by default (LIM-01). */
export function scoped<T>(model: Model<T>, ctx: BusinessContext, options: ScopeOptions = {}) {
  const hasArchive = Boolean(model.schema.path("archivedAt"));
  const f = (filter: QueryFilter<T> = {}) =>
    scopeFilter(ctx, filter, hasArchive ? options : { ...options, includeArchived: true });

  return {
    filter: f,
    find: (filter?: QueryFilter<T>) => model.find(f(filter)).lean(),
    findOne: (filter?: QueryFilter<T>) => model.findOne(f(filter)).lean(),
    findById: (id: Types.ObjectId | string) =>
      model.findOne(f({ _id: id } as QueryFilter<T>)).lean(),
    countDocuments: (filter?: QueryFilter<T>) => model.countDocuments(f(filter)),
    exists: (filter?: QueryFilter<T>) => model.exists(f(filter)),
  };
}
