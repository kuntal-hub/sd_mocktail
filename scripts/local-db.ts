/**
 * pnpm db:local
 *
 * Runs a local MongoDB replica set for development, so the app works without an Atlas account or a
 * MongoDB installation. Data is kept in the git-ignored `.local-db/` folder between runs
 * (`.local-db-<port>/` when LOCAL_DB_PORT is set).
 * Leave this running in one terminal and use the printed MONGODB_URI in .env.local.
 * Development only: production uses MongoDB Atlas (docs/SETUP.md).
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { startReplicaSet } from "./lib/memory-db";

const PORT = Number(process.env.LOCAL_DB_PORT ?? 27017);

async function main(): Promise<void> {
  // A replica set remembers its own port, so data from one port cannot be opened on another.
  const dbPath = path.resolve(PORT === 27017 ? ".local-db" : `.local-db-${PORT}`);
  mkdirSync(dbPath, { recursive: true });
  const replSet = await startReplicaSet({ port: PORT, dbPath });
  const uri = replSet.getUri();
  console.log("");
  console.log("Local MongoDB replica set is running.");
  console.log(`  Data folder: ${dbPath}`);
  console.log(`  Put this line in .env.local:  MONGODB_URI=${uri}`);
  console.log("  Press Ctrl+C to stop it.");

  const stop = async () => {
    await replSet.stop({ doCleanup: false, force: false });
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  console.error(`If port ${PORT} is busy, set LOCAL_DB_PORT to another port and update MONGODB_URI.`);
  process.exit(1);
});
