import type { Types } from "mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { recordAudit } from "@/modules/system/service";
import { BackupFileError, type BackupInfo, type BackupRecord, readBackup } from "./format";
import { countRecords, rawDatabase } from "./queries";

/** Every download of business data is written down: who, when and what (SEC-09). */
export async function recordExport(owner: BusinessContext & { userId: Types.ObjectId }, what: string): Promise<void> {
  await recordAudit(owner, {
    actorUserId: owner.userId,
    actorRole: "owner",
    category: "export",
    action: `${what}.downloaded`,
    entity: "export",
  });
}

const BATCH = 500;

/**
 * Puts a backup into the database. The whole file is checked before anything changes. A database
 * that holds records is refused unless `replace` is set, which deletes them all first.
 * Only scripts/restore.ts calls this: it asks the questions about live databases (guard.ts).
 */
export async function restoreBackup(
  open: () => AsyncIterable<string>,
  options: { replace: boolean },
): Promise<BackupInfo> {
  const info = await readBackup(open());
  if ((await countRecords()) > 0 && !options.replace) {
    throw new BackupFileError("The database is not empty. Nothing was changed.");
  }
  const { db, names } = await rawDatabase();
  // Old sessions and codes go in every case: they belong to the people of the old data.
  for (const name of names) await db.collection(name).deleteMany({});

  let batch: BackupRecord[] = [];
  const flush = async () => {
    const collection = batch[0]?.collection;
    if (collection) await db.collection(collection).insertMany(batch.map((r) => r.doc));
    batch = [];
  };
  await readBackup(open(), async (record) => {
    if (batch.length >= BATCH || (batch[0] && batch[0].collection !== record.collection)) await flush();
    batch.push(record);
  });
  await flush();

  if (info.kind === "download") {
    // The two-step secrets are not in this kind of file, so nobody could pass that step.
    await db.collection("users").updateMany({ twoFactorEnabled: true }, { $set: { twoFactorEnabled: false } });
  }
  for (const [name, expected] of Object.entries(info.counts)) {
    const found = await db.collection(name).countDocuments();
    if (found !== expected) {
      throw new Error(`"${name}" holds ${found} records after the restore, not ${expected}. Restore again with --replace.`);
    }
  }
  const business = await db.collection("businesses").findOne({}, { projection: { _id: 1 } });
  if (business) {
    await recordAudit(
      { businessId: business._id },
      { actorRole: "system", category: "export", action: "backup.restored", entity: "export" },
    );
  }
  return info;
}
