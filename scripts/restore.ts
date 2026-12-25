/**
 * pnpm restore <file> [--replace] [--confirm=<database name>]
 *
 * Puts a backup into the database of the current settings.
 *   --replace   needed when that database holds records: ALL of them are deleted first
 *   --confirm   needed for production, or a database on another computer: its exact name
 * The whole file is checked before anything changes. Everyone has to sign in again afterwards.
 */
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createInterface } from "node:readline";
import { loadEnvFiles } from "./lib/load-env";

loadEnvFiles();

async function main(): Promise<void> {
  const { getEnv } = await import("../src/lib/env");
  const { disconnectDb } = await import("../src/lib/db/mongoose");
  const { restoreRefusal } = await import("../src/modules/backup/guard");
  const { countRecords } = await import("../src/modules/backup/queries");
  const { restoreBackup } = await import("../src/modules/backup/service");

  try {
    const args = process.argv.slice(2);
    const files = args.filter((a) => !a.startsWith("--"));
    const unknown = args.find((a) => a.startsWith("--") && a !== "--replace" && !a.startsWith("--confirm="));
    if (unknown) throw new Error(`Unknown option ${unknown}. Nothing was changed.`);
    const [file] = files;
    if (!file || files.length > 1) throw new Error("Use: pnpm restore <file> [--replace] [--confirm=<database name>]");
    if (!(await stat(file).catch(() => null))?.isFile()) throw new Error(`There is no file ${file}.`);

    const env = getEnv();
    const replace = args.includes("--replace");
    const refusal = restoreRefusal({
      appEnv: env.appEnv,
      uri: env.mongodbUri,
      dbName: env.mongodbDb,
      existing: await countRecords(),
      replace,
      confirm: args.find((a) => a.startsWith("--confirm="))?.slice("--confirm=".length) ?? null,
    });
    if (refusal) throw new Error(`${refusal}\nNothing was changed.`);

    console.log(`Restoring into "${env.mongodbDb}" (APP_ENV=${env.appEnv})...`);
    const open = () => createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity });
    const { kind, createdAt, counts } = await restoreBackup(open, { replace });
    for (const [name, count] of Object.entries(counts)) console.log(`  ${name}: ${count}`);
    console.log(`Done. The backup was made at ${createdAt}.`);
    if (kind === "download") {
      console.log("This file has no passwords. Run `pnpm owner:reset` to sign in again;");
      console.log("customers and vendors use Forgot password.");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}

void main();
