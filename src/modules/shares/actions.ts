"use server";

import { Types } from "mongoose";
import { headers } from "next/headers";
import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { isRealVisit, SHARE_TOKEN } from "@/core/share";
import { objectIdString } from "@/core/validation";
import { getActor, requireUser } from "@/lib/auth/guards";
import { requestInfo } from "@/lib/auth/request";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getBusinessContext } from "@/modules/business/queries";
import { recordReplyOpened } from "@/modules/guests/service";
import { recordShareOpened, revokeShareLink } from "./service";

/**
 * Called by the shared page itself once a person really sees it (D-048). The answer is always the
 * same, so it tells nothing about whether the link works.
 */
export async function recordOpenedAction(token: unknown): Promise<null> {
  if (typeof token !== "string" || !SHARE_TOKEN.test(token)) return null;
  const request = await headers();
  if (!isRealVisit(request)) return null;
  try {
    await enforceRateLimit("shareOpened", "ip", requestInfo(request).ip ?? "unknown");
    const [ctx, viewer] = await Promise.all([getBusinessContext(), getActor()]);
    await Promise.all([recordShareOpened(ctx, token, viewer?.userId ?? null), recordReplyOpened(ctx, token, viewer?.userId ?? null)]);
  } catch {
    // Too many visits from one address, or the database is away: the page itself still works.
  }
  return null;
}

export async function revokeShareAction(id: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const person = await requireUser();
    await revokeShareLink(person, new Types.ObjectId(objectIdString.parse(id)));
    return null;
  });
  if (result.ok) refresh();
  return result;
}
