/**
 * pnpm backup [--out=folder/name.jsonl]
 *
 * Saves every record of the database in one file (default: the backups folder, which git ignores).
 * The file also holds sign-in data (password hashes, two-step secrets) so that a restore brings
 * everyone's login back. Keep it as safe as the database itself. Uploaded photos and documents are
 * not in it: they are in file storage.
 */
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { loadEnvFiles } from "./lib/load-env";

loadEnvFiles();

async function main(): Promise<void> {
  const { getEnv } = await import("../src/lib/env");
  const { disconnectDb } = await import("../src/lib/db/mongoose");
  const { backupLines, countRecords } = await import("../src/modules/backup/queries");

  try {
    const env = getEnv();
    const asked = process.argv.find((a) => a.startsWith("--out="))?.slice("--out=".length);
    const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
    const file = path.resolve(asked || path.join("backups", `${env.mongodbDb}-${stamp}.jsonl`));
    if (await stat(file).catch(() => null)) throw new Error(`${file} already exists. Choose another name.`);
    if ((await countRecords()) === 0) throw new Error(`The database "${env.mongodbDb}" is empty: there is nothing to save.`);
    console.log(`Saving the database "${env.mongodbDb}" (APP_ENV=${env.appEnv})...`);
    await mkdir(path.dirname(file), { recursive: true });

    // Only a finished file gets its real name. 0600: readable by this user only, where supported.
    const unfinished = `${file}.part`;
    try {
      await pipeline(Readable.from(backupLines("full")), createWriteStream(unfinished, { mode: 0o600 }));
      await rename(unfinished, file);
    } catch (error) {
      await rm(unfinished, { force: true });
      throw error;
    }
    console.log(`Saved ${file} (${(await stat(file)).size.toLocaleString("en-IN")} bytes).`);
    console.log("Keep this file private: it holds customers' details and sign-in data.");
    console.log("Uploaded photos and documents are not in it; they are in file storage.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}

void main();
