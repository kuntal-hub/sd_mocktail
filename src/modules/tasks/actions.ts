"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type Result, toResult } from "@/core/result";
import { objectIdString } from "@/core/validation";
import { type CustomerActor, requireCustomer, requireOwner } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/rate-limit";
import { taskAssignee, taskForm, taskRef, timelineForm } from "./schema";
import { assignTask, removeTask, saveTask, saveTimeline, setTaskDone } from "./service";

/* What is to be done for an event. What this person may change is decided in the service, every time. */

async function work(run: (person: CustomerActor) => Promise<void>): Promise<Result<void>> {
  const result = await toResult(async () => {
    const person = await requireCustomer();
    await enforceRateLimit("draftSave", "user", person.userId.toHexString());
    return run(person);
  });
  if (result.ok) refresh();
  return result;
}

export async function saveTaskAction(input: unknown): Promise<Result<void>> {
  return work((person) => saveTask(person, taskForm.parse(input)));
}
export async function setTaskDoneAction(ref: unknown, done: unknown): Promise<Result<void>> {
  return work((person) => setTaskDone(person, taskRef.parse(ref), z.boolean().parse(done)));
}
export async function assignTaskAction(ref: unknown, assignee: unknown): Promise<Result<void>> {
  return work((person) => assignTask(person, taskRef.parse(ref), taskAssignee.parse(assignee)));
}
export async function removeTaskAction(eventId: unknown, id: unknown): Promise<Result<void>> {
  return work((person) => removeTask(person, objectIdString.parse(eventId), objectIdString.parse(id)));
}

export async function saveTimelineAction(input: unknown): Promise<Result<void>> {
  const result = await toResult(async () => saveTimeline(await requireOwner(), timelineForm.parse(input)));
  if (result.ok) refresh();
  return result;
}
