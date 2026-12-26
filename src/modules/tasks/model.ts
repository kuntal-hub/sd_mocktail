import { Schema, type InferSchemaType } from "mongoose";
import { type BaseFields, basePlugin } from "@/lib/db/base-plugin";
import { defineModel } from "@/lib/db/model";

/**
 * eventTasks (§14.7): tasks people wrote themselves, and what they did with a step of the owner's list
 * (who takes it, whether it is done). The steps themselves are worked out when they are read.
 */
const taskSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "EventPlan", required: true, immutable: true },
    /** the step of the list this belongs to; null for a task of their own */
    stepKey: { type: String, default: null, immutable: true },
    /** only for a task of their own */
    title: { type: String, default: "" },
    dueDate: { type: String, default: null },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
    doneBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    doneByName: { type: String, default: "" },
    /** a family member of this event; null = nobody in particular */
    assigneeId: { type: Schema.Types.ObjectId, ref: "FamilyMember", default: null },
  },
  { collection: "eventTasks" },
);
taskSchema.plugin(basePlugin);
taskSchema.index({ eventId: 1, createdAt: 1 });
taskSchema.index({ eventId: 1, stepKey: 1 }, { unique: true, partialFilterExpression: { stepKey: { $type: "string" } } });

export type EventTaskDoc = InferSchemaType<typeof taskSchema> & BaseFields;
export const EventTask = defineModel<EventTaskDoc>("EventTask", taskSchema);
