import type { ClientSession } from "mongoose";
import { connectDb, mongoose } from "./mongoose";

/**
 * Runs `fn` inside a MongoDB transaction (ARCH-06). Any change to more than one collection must use it.
 *
 * Mongoose's transactionAsyncLocalStorage is on, so every query inside `fn` joins the transaction
 * without passing the session around. The session is still given to `fn` for driver-level calls.
 * Transient errors are retried by the driver; an error thrown by `fn` aborts and is re-thrown.
 */
export async function withTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  await connectDb();
  return mongoose.connection.transaction(fn, {
    readConcern: { level: "snapshot" },
    writeConcern: { w: "majority" },
    readPreference: "primary",
  });
}
