import type { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import {
  type BackupKind,
  belongsInBackup,
  endLine,
  headerLine,
  recordLine,
  TEMPORARY_COLLECTIONS,
  withoutSecrets,
} from "./format";

/** The plain database driver, for work on whole collections. */
export async function rawDatabase() {
  const { connection } = await connectDb();
  if (!connection.db) throw new Error("the database is not connected");
  const db = connection.db;
  const all = await db.listCollections({ type: "collection" }, { nameOnly: true }).toArray();
  const names = all.map((c) => c.name).filter((name) => !name.startsWith("system."));
  return { db, client: connection.getClient(), names: names.sort() };
}

/**
 * The lines of a backup file. The list of collections comes from the database itself, so a module
 * added later is included without a change here. Everything is read as it was at one moment.
 * With `businessId`, records of any other business are left out.
 */
export async function* backupLines(kind: BackupKind, businessId?: Types.ObjectId): AsyncGenerator<string> {
  const { db, client, names } = await rawDatabase();
  const session = client.startSession({ snapshot: true });
  const counts: Record<string, number> = {};
  try {
    yield headerLine(kind, new Date());
    for (const name of names.filter((n) => belongsInBackup(n, kind))) {
      const mine = name === "businesses" ? { _id: businessId } : { businessId: { $in: [businessId, null] } };
      for await (const doc of db.collection(name).find(businessId ? mine : {}, { session })) {
        yield recordLine(name, kind === "full" ? doc : (withoutSecrets(doc) as object));
        counts[name] = (counts[name] ?? 0) + 1;
      }
    }
    yield endLine(counts);
  } finally {
    await session.endSession();
  }
}

/** How many records the database holds, short-lived ones aside. */
export async function countRecords(): Promise<number> {
  const { db, names } = await rawDatabase();
  const lasting = names.filter((name) => !TEMPORARY_COLLECTIONS.has(name));
  const counts = await Promise.all(lasting.map((name) => db.collection(name).countDocuments()));
  return counts.reduce((total, n) => total + n, 0);
}
