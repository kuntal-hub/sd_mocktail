import { after } from "next/server";

/**
 * Runs work after the response is sent. Outside a request (scripts, tests) there is no response to
 * wait for, so the work runs at once.
 */
export async function runAfterResponse(work: () => Promise<void>): Promise<void> {
  try {
    after(work);
  } catch {
    await work();
  }
}
