import { readFile, writeFile } from "node:fs/promises";
import { BSON } from "mongodb";
import mongoose from "mongoose";

const { EJSON } = BSON;

/**
 * The seeded documents that belong to one build. Public pages are prepared during the build and hold the
 * ids of that database, so a browser test run that reuses the build needs the same documents again.
 */
const FILE = ".next/e2e-seed.json";

const database = () => {
  const db = mongoose.connection.db;
  if (!db) throw new Error("connect to the database first");
  return db;
};

export async function readSeed(): Promise<string> {
  const db = database();
  const out: Record<string, unknown[]> = {};
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) out[name] = await db.collection(name).find().toArray();
  return EJSON.stringify(out, { relaxed: false });
}

export const keepSeed = (seed: string): Promise<void> => writeFile(FILE, seed);

/** Replaces what was just seeded with the documents of the last build. False when that build kept none. */
export async function restoreSeed(): Promise<boolean> {
  const text = await readFile(FILE, "utf8").catch(() => null);
  if (!text) return false;
  const db = database();
  const all = EJSON.parse(text, { relaxed: false }) as Record<string, Record<string, unknown>[]>;
  for (const [name, rows] of Object.entries(all)) {
    await db.collection(name).deleteMany({});
    if (rows.length > 0) await db.collection(name).insertMany(rows as never[]);
  }
  return true;
}
