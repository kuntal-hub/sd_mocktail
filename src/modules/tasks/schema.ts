import { z } from "zod";
import { AUTO_RULES } from "@/core/planning";
import { emptyableText, localDate, objectIdString, requiredText, version, wholeNumber } from "@/core/validation";

const stepKey = z.string().regex(/^[a-z0-9-]{1,40}$/);
const optionalMember = z.union([z.literal("").transform(() => null), objectIdString]);

/** A task of their own by its id, or a step of the owner's list by its key. */
export const taskRef = z.object({
  eventId: objectIdString,
  task: z.union([z.object({ id: objectIdString }), z.object({ step: stepKey })]),
});
export type TaskRef = z.output<typeof taskRef>;

export const taskForm = z.object({
  eventId: objectIdString,
  /** "" for a new one */
  id: z.union([z.literal(""), objectIdString]),
  title: requiredText(150),
  due: z.union([z.literal("").transform(() => null), localDate]),
  assignee: optionalMember,
});
export type TaskFormValues = z.input<typeof taskForm>;
export type TaskInput = z.output<typeof taskForm>;

export const taskAssignee = optionalMember;

export const MAX_STEPS = 30;

/** The owner's list of steps. */
export const timelineForm = z.object({
  steps: z
    .array(
      z.object({
        /** "" for a line that is new */
        key: z.union([z.literal(""), stepKey]),
        en: requiredText(120),
        bn: emptyableText(120),
        daysBefore: wholeNumber(0, 730),
        autoRule: z.union([z.literal("").transform(() => null), z.enum(AUTO_RULES)]),
      }),
    )
    .min(1, "settings.errors.noSteps")
    .max(MAX_STEPS, "validation.tooLarge")
    .superRefine((steps, ctx) => {
      steps.forEach((s, i) => {
        if (s.autoRule && steps.findIndex((x) => x.autoRule === s.autoRule) !== i) ctx.addIssue({ code: "custom", path: [i, "autoRule"], message: "settings.errors.sameRule" });
      });
    }),
  version,
});
export type TimelineFormValues = z.input<typeof timelineForm>;
export type TimelineInput = z.output<typeof timelineForm>;
