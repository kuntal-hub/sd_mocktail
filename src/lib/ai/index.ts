import { getEnv } from "@/lib/env";

/** One question to the outside service of the design studio, the only place that uses one (§14.1). */
export interface AssistantQuestion {
  rules: string;
  question: string;
  /** JSON Schema of the answer */
  shape: object;
  /** a JPEG as base64 */
  photo: string | null;
}

/** Is a service set up (AI_PROVIDER)? Without one the app works in full, with the planner instead. */
export const hasAssistant = (): boolean => getEnv().ai.provider !== "none";

/** The answer as text; it is not checked here. Throws when there is none. */
export async function askAssistant(question: AssistantQuestion): Promise<string> {
  const { ai } = getEnv();
  if (ai.provider === "none") throw new Error("no assistant is set up");
  const { askGemini } = await import("./gemini"); // loaded only when it is used
  return askGemini(ai, question);
}
