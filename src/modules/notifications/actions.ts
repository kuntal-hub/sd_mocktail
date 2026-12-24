"use server";

import { Types } from "mongoose";
import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { requireOwner, requireUser } from "@/lib/auth/guards";
import { templateForm } from "./schema";
import { markNotificationsRead, resendEmail, type ResendOutcome, saveTemplate } from "./service";

export async function markReadAction(id: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const actor = await requireUser();
    await markNotificationsRead(actor, id === "all" ? "all" : new Types.ObjectId(objectIdString.parse(id)));
    return null;
  });
  if (result.ok) refresh();
  return result;
}

export async function saveTemplateAction(input: unknown): Promise<Result<null>> {
  const result = await toResult(async () => {
    const owner = await requireOwner();
    await saveTemplate(owner, templateForm.parse(input));
    return null;
  });
  if (result.ok) refresh();
  return result;
}

export async function resendEmailAction(id: unknown): Promise<Result<ResendOutcome>> {
  const result = await toResult(async () => {
    const owner = await requireOwner();
    return resendEmail(owner, new Types.ObjectId(objectIdString.parse(id)));
  });
  if (result.ok) refresh();
  return result;
}
