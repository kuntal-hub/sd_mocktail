import { GoogleGenAI } from "@google/genai";
import type { AssistantQuestion } from "./index";

/** Free hosts stop a request after a minute; the customer should have the planner well before that. */
const PATIENCE_MS = 40_000;

/** Google Gemini, text only. The model comes from GEMINI_MODEL, so it can change without new code. */
export async function askGemini({ apiKey, model }: { apiKey: string; model: string }, { rules, question, shape, photo }: AssistantQuestion): Promise<string> {
  const response = await new GoogleGenAI({ apiKey }).models.generateContent({
    model,
    contents: [{ role: "user", parts: [{ text: question }, ...(photo ? [{ inlineData: { mimeType: "image/jpeg", data: photo } }] : [])] }],
    config: {
      systemInstruction: rules,
      responseMimeType: "application/json",
      responseJsonSchema: shape,
      abortSignal: AbortSignal.timeout(PATIENCE_MS),
    },
  });
  if (!response.text) throw new Error("the answer was empty");
  return response.text;
}
