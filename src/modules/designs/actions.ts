"use server";

import { Types } from "mongoose";
import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type CustomerActor, requireCustomer } from "@/lib/auth/guards";
import { getEnv } from "@/lib/env";
import { enforceRateLimit } from "@/lib/rate-limit";
import { designForm, shareDesignForm } from "./schema";
import { archiveDesign, saveDesign, shareDesign } from "./service";

/** The customer's own menu cards and invitations. Every action works on the signed-in customer only. */
async function own<T>(work: (self: CustomerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireCustomer()));
  if (result.ok) refresh();
  return result;
}

/** Returns the id, so a new card gets its own address. */
export async function saveDesignAction(input: unknown): Promise<Result<string>> {
  return own((self) => saveDesign(self, designForm.parse(input)));
}

export async function removeDesignAction(id: unknown): Promise<Result<null>> {
  return own(async (self) => {
    await archiveDesign(self, new Types.ObjectId(objectIdString.parse(id)));
    return null;
  });
}

/** A private, view-only link. Its address is returned this once and never again. */
export async function shareDesignAction(input: unknown): Promise<Result<{ url: string }>> {
  return own(async (self) => {
    const { id, days } = shareDesignForm.parse(input);
    await enforceRateLimit("shareCreate", "user", self.userId.toHexString());
    const { token } = await shareDesign(self, new Types.ObjectId(id), days);
    return { url: `${getEnv().appUrl}/${self.locale}/r/${token}` };
  });
}
