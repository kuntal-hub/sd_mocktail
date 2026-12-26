import { z } from "zod";
import { CONCEPT_LIMITS, mentionsPrice } from "@/core/concepts";
import { cleanText } from "@/lib/sanitize";
import { DECOR_AREAS, type DecorArea } from "@/modules/themes/constants";

/**
 * What an outside service may answer (AI-02, AI-04). Nothing of it is trusted: a field we did not ask
 * for, such as a price, refuses the whole answer; so does a price inside a text. A service that is
 * not in our catalogue is left out.
 */
const L = CONCEPT_LIMITS;
const words = (max: number) =>
  z
    .string()
    .transform((text) => cleanText(text, { multiline: true }))
    .pipe(z.string().min(1).max(max))
    .refine((text) => !mentionsPrice(text), "a price in a text");

const reply = z.strictObject({
  name: words(L.name),
  story: words(L.story),
  palette: z
    .array(
      z.strictObject({
        name: words(L.colourName),
        hex: z
          .string()
          .regex(/^#[0-9a-f]{6}$/i)
          .transform((v) => v.toUpperCase()),
      }),
    )
    .min(1)
    .max(L.colours),
  areas: z
    .array(z.strictObject({ area: z.enum(DECOR_AREAS), text: words(L.area) }))
    .min(1)
    .max(DECOR_AREAS.length)
    .refine((list) => new Set(list.map((a) => a.area)).size === list.length),
  menuMood: words(L.menuMood),
  services: z.array(z.string().max(120)).max(60),
});

export interface Look {
  name: string;
  story: string;
  palette: { name: string; hex: string }[];
  areas: { area: DecorArea; text: string }[];
  menuMood: string;
  serviceIds: string[];
}

/** The answer as a look, or null when it cannot be used. `services` are the ones we offered, by their address name. */
export function readReply(json: string, services: readonly { id: string; slug: string }[], locale: "en" | "bn"): Look | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  const parsed = reply.safeParse(raw);
  if (!parsed.success) return null;
  const { services: wanted, ...look } = parsed.data;
  // All of it is in the customer's language (AI-02).
  if (/\p{Script=Bengali}/u.test(look.story) !== (locale === "bn")) return null;
  const ids = wanted.flatMap((slug) => services.find((s) => s.slug === slug)?.id ?? []);
  return { ...look, serviceIds: [...new Set(ids)].slice(0, L.services) };
}

const text = (description: string) => ({ type: "string", description });
/** The same shape for the service itself. Our own check above is what counts. */
export const replyShape = (slugs: readonly string[]) => ({
  type: "object",
  additionalProperties: false,
  required: ["name", "story", "palette", "areas", "menuMood", "services"],
  properties: {
    name: text("A short name for the look, at most 60 characters"),
    story: text("What the look feels like, two to four sentences, at most 700 characters"),
    palette: {
      type: "array",
      minItems: 3,
      maxItems: L.colours,
      items: { type: "object", additionalProperties: false, required: ["name", "hex"], properties: { name: text("Name of the colour, at most 30 characters"), hex: text("The colour as #RRGGBB") } },
    },
    areas: {
      type: "array",
      minItems: DECOR_AREAS.length,
      maxItems: DECOR_AREAS.length,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["area", "text"],
        properties: { area: { type: "string", enum: [...DECOR_AREAS] }, text: text("What to do there, one or two sentences, at most 300 characters") },
      },
    },
    menuMood: text("The feeling of the food and drinks, one or two sentences, at most 300 characters"),
    services: { type: "array", maxItems: 8, items: { type: "string", enum: [...slugs] } },
  },
});
