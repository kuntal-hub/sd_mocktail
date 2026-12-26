"use server";

import { refresh } from "next/cache";
import { type Result, toResult } from "@/core/result";
import { requireOwner, requireVendor } from "@/lib/auth/guards";
import {
  assignmentCancel,
  completionApproval,
  correctionForm,
  dayForm,
  phoneShare,
  progressForm,
  quoteDecision,
  quoteForm,
  requestAnswer,
  vendorRequest,
  workMove,
} from "./schema";
import {
  answerRequest,
  approveCompletion,
  asVendor,
  cancelAssignment,
  decideQuote,
  forVendor,
  moveOwnWork,
  reportProgress,
  requestQuotes,
  sharePhone,
  submitQuote,
} from "./service";
import { correctUpdate, reportDay } from "./tracker";

async function run(work: () => Promise<void>): Promise<Result<void>> {
  const result = await toResult(work);
  if (result.ok) refresh();
  return result;
}

// --- The owner ---

export async function requestQuotesAction(input: unknown): Promise<Result<void>> {
  return run(async () => requestQuotes(await requireOwner(), vendorRequest.parse(input)));
}

export async function decideQuoteAction(input: unknown): Promise<Result<void>> {
  return run(async () => decideQuote(await requireOwner(), quoteDecision.parse(input)));
}

export async function cancelAssignmentAction(input: unknown): Promise<Result<void>> {
  return run(async () => cancelAssignment(await requireOwner(), assignmentCancel.parse(input)));
}

export async function sharePhoneAction(input: unknown): Promise<Result<void>> {
  return run(async () => sharePhone(await requireOwner(), phoneShare.parse(input)));
}

export async function approveCompletionAction(input: unknown): Promise<Result<void>> {
  return run(async () => approveCompletion(await requireOwner(), completionApproval.parse(input)));
}

export async function reportDayAction(input: unknown): Promise<Result<void>> {
  return run(async () => reportDay(await requireOwner(), dayForm.parse(input)));
}

export async function correctUpdateAction(input: unknown): Promise<Result<void>> {
  return run(async () => correctUpdate(await requireOwner(), correctionForm.parse(input)));
}

/** For a vendor without a login: the owner writes down what they said by phone. */
export async function writeDownAnswerAction(input: unknown): Promise<Result<void>> {
  return run(async () => answerRequest(forVendor(await requireOwner()), requestAnswer.parse(input)));
}

export async function writeDownQuoteAction(input: unknown): Promise<Result<void>> {
  return run(async () => submitQuote(forVendor(await requireOwner()), quoteForm.parse(input)));
}

// --- The vendor ---

export async function answerRequestAction(input: unknown): Promise<Result<void>> {
  return run(async () => answerRequest(asVendor(await requireVendor()), requestAnswer.parse(input)));
}

export async function submitQuoteAction(input: unknown): Promise<Result<void>> {
  return run(async () => submitQuote(asVendor(await requireVendor()), quoteForm.parse(input)));
}

export async function moveWorkAction(input: unknown): Promise<Result<void>> {
  return run(async () => moveOwnWork(await requireVendor(), workMove.parse(input)));
}

export async function reportProgressAction(input: unknown): Promise<Result<void>> {
  return run(async () => reportProgress(await requireVendor(), progressForm.parse(input)));
}
