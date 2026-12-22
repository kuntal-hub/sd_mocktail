import { MongoMemoryReplSet } from "mongodb-memory-server";

/**
 * A single-node MongoDB replica set from the binary that mongodb-memory-server downloads.
 * Transactions need a replica set, so a plain mongod would not do.
 */
export async function startReplicaSet(options: { port?: number; dbPath?: string } = {}) {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [
      {
        ...(options.port ? { port: options.port } : {}),
        ...(options.dbPath ? { dbPath: options.dbPath } : {}),
      },
    ],
  });
  await replSet.waitUntilRunning();
  return replSet;
}
