import type { Schema } from "mongoose";

const DELETE_OPS = ["deleteOne", "deleteMany", "findOneAndDelete", "findOneAndReplace", "replaceOne"] as const;

/** Financial records are voided, never removed (PAY-08): the model itself refuses to delete them. */
export function financialRecord(schema: Schema): void {
  const name = String(schema.get("collection") ?? "this collection");
  for (const op of DELETE_OPS) {
    schema.pre(op, function refuseDelete() {
      throw new Error(`${name} holds financial records: void them, never delete them`);
    });
  }
}
