"use client";

import type { MediaPurpose } from "@/core/media";
import type { ResultError } from "@/core/result";
import type { UploadTicket } from "@/lib/storage/types";
import { startUploadAction } from "../actions";

/**
 * Sends one file from the browser straight to storage and reports real progress. Returns the asset
 * id; the caller's own action then checks the stored file and uses it.
 */
export async function uploadFile(
  purpose: MediaPurpose,
  file: File,
  errorText: (error: Pick<ResultError, "messageKey" | "values">) => string,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<string> {
  const offline = () => new Error(errorText({ messageKey: "errors.offline" }));
  const started = await startUploadAction({ purpose, name: file.name, type: file.type, size: file.size }).catch(() => null);
  if (!started) throw offline();
  if (!started.ok) throw new Error(errorText(started.error));
  await send(started.data.ticket, file, onProgress, signal).catch((status: unknown) => {
    throw status === "refused" ? new Error(errorText({ messageKey: "validation.fileType" })) : offline();
  });
  return started.data.assetId;
}

/** XMLHttpRequest, because fetch cannot report how much of an upload is done. */
function send(ticket: UploadTicket, file: File, onProgress: (f: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    for (const [name, value] of Object.entries(ticket.fields)) body.append(name, value);
    body.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(xhr.status < 500 ? "refused" : "failed"));
    xhr.onerror = () => reject("failed");
    xhr.onabort = () => reject("aborted");
    signal.addEventListener("abort", () => xhr.abort());
    xhr.open("POST", ticket.url);
    xhr.send(body);
  });
}
