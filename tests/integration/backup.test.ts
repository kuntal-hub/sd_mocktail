import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toLocalDate } from "@/core/dates";
import { newRequestKey } from "@/core/money-form";
import { parseCsvTable } from "@/lib/csv";
import { mongoose } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { buildCsv } from "@/modules/backup/csv";
import { CSV_EXPORTS } from "@/modules/backup/exports";
import { type BackupKind, readBackup, withoutSecrets } from "@/modules/backup/format";
import { backupLines, countRecords } from "@/modules/backup/queries";
import { restoreBackup } from "@/modules/backup/service";
import { expenseForm } from "@/modules/expenses/schema";
import { addExpense, voidExpense } from "@/modules/expenses/service";
import { partnerForm } from "@/modules/partnership/schema";
import { savePartner } from "@/modules/partnership/service";
import { createOwner } from "@/modules/users/service";
import { clearAccounts, headersFor, registerCustomer, registerVendor, setupBusiness } from "../setup/auth";

/** IMP-05: a backup is only real if it can be put back. */
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const today = toLocalDate();
const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const run = promisify(execFile);
let ctx: BusinessContext;
let dir: string;

const db = () => mongoose.connection.db!;
async function wipe() {
  for (const { name } of await db().listCollections().toArray()) await db().collection(name).deleteMany({});
}
async function* from(lines: string[]) {
  yield* lines;
}
async function save(kind: BackupKind): Promise<string[]> {
  const lines: string[] = [];
  for await (const line of backupLines(kind, kind === "download" ? ctx.businessId : undefined)) lines.push(line);
  return lines;
}
/** Every record of the database as text, short-lived collections and the audit log aside. */
async function everything(leaveOut: string[] = []): Promise<Record<string, string[]>> {
  const skip = new Set(["sessions", "verifications", "rateLimits", "idempotencyKeys", "pendingRegistrations", "auditLogs", ...leaveOut]);
  const out: Record<string, string[]> = {};
  for (const { name } of await db().listCollections().toArray()) {
    if (skip.has(name)) continue;
    const docs = await db().collection(name).find().sort({ _id: 1 }).toArray();
    if (docs.length > 0) out[name] = docs.map((d) => mongoose.mongo.BSON.EJSON.stringify(d, { relaxed: false }));
  }
  return out;
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "sd-backup-"));
});
afterAll(async () => rm(dir, { recursive: true, force: true }));

beforeEach(async () => {
  await wipe();
  ctx = await setupBusiness();
  await clearAccounts();
  const owner = { ...ctx, userId: await createOwner(ctx, OWNER) };
  await registerCustomer(ctx, "customer@example.com");
  await registerVendor(ctx, "vendor@example.com");
  const ravi = await savePartner(
    owner,
    partnerForm.parse({ id: "", name: "রবি Ravi", phone: "", email: "", joinedOn: today, active: true, notes: "", version: 0 }),
  );
  const expense = (description: string, partnerId: string) =>
    addExpense(
      owner,
      newRequestKey(),
      expenseForm.parse({
        category: "transport",
        description,
        amount: 1234_56,
        date: today,
        paid: "paid",
        paidAmount: null,
        paidOn: today,
        method: "cash",
        partnerId,
        notes: "",
        billAssetId: "",
        bookingId: "",
        doubleCountOk: false,
      }),
    );
  await expense("=HYPERLINK(1)", ravi);
  await voidExpense(owner, { id: await expense("ভ্যান ভাড়া, \"দুই দিন\"", ""), reason: "Twice" });
  await db().collection("twoFactors").insertOne({ secret: "TWOFACTORSECRET", backupCodes: "BACKUPCODES", businessId: null });
  await db().collection("users").updateOne({ role: "owner" }, { $set: { twoFactorEnabled: true } });
});

describe("backup and restore", () => {
  it("brings every record back exactly, sign-in included", async () => {
    await headersFor(OWNER.email, OWNER.password);
    const before = await everything();
    const lines = await save("full");
    await wipe();
    expect(await countRecords()).toBe(0);
    const info = await restoreBackup(() => from(lines), { replace: false });
    expect(await everything()).toEqual(before);
    expect(info.counts).toMatchObject({ expenses: 2, partners: 1, partnerLedger: 1, users: 3, accounts: 3, twoFactors: 1 });
    // Nobody is still signed in from before, but the password works.
    expect(await db().collection("sessions").countDocuments()).toBe(0);
    await db().collection("users").updateOne({ role: "owner" }, { $set: { twoFactorEnabled: false } });
    await expect(headersFor(OWNER.email, OWNER.password)).resolves.toBeInstanceOf(Headers);
  });

  it("refuses a database that is not empty, and changes nothing", async () => {
    const lines = await save("full");
    const before = await everything();
    await expect(restoreBackup(() => from(lines), { replace: false })).rejects.toThrow("not empty");
    expect(await everything()).toEqual(before);
    await db().collection("partners").insertOne({ name: "added later" });
    await restoreBackup(() => from(lines), { replace: true });
    expect(await everything()).toEqual(before);
  });

  it("refuses a file that is cut short, changed or something else, before changing anything", async () => {
    const lines = await save("full");
    const before = await everything();
    const bad: [string, string[]][] = [
      ["cut short", lines.slice(0, -1)],
      ["damaged", [...lines.slice(0, 2), ...lines.slice(3)]],
      ["not a backup", ["hello"]],
      ["not a backup", ['{"format":"other"}']],
      ["empty", []],
      ["after the end", [...lines, lines[1]!]],
      ["not a record", [lines[0]!, '{"c":"system.users","d":{"_id":1}}', ...lines.slice(1)]],
      ["does not belong", [lines[0]!, '{"c":"sessions","d":{"_id":1}}', ...lines.slice(1)]],
    ];
    for (const [why, file] of bad) {
      await expect(restoreBackup(() => from(file), { replace: true }), why).rejects.toThrow(why);
    }
    expect(await everything()).toEqual(before);
  });

  it("gives the owner a download without any password or secret, which can be restored too", async () => {
    const lines = await save("download");
    const text = lines.join("");
    const hashes = await db().collection("accounts").find().toArray();
    expect(hashes).toHaveLength(3);
    for (const { password } of hashes) expect(text).not.toContain(String(password));
    for (const secret of ["TWOFACTORSECRET", "BACKUPCODES", "ipHash", '"c":"accounts"', '"c":"twoFactors"', '"c":"sessions"']) {
      expect(text).not.toContain(secret);
    }
    const before = await everything(["accounts", "twoFactors", "users"]);
    await wipe();
    await restoreBackup(() => from(lines), { replace: false });
    expect(await everything(["users"])).toEqual(before);
    // The second step cannot be passed without its secret, so it is off.
    expect(await db().collection("users").countDocuments({ twoFactorEnabled: true })).toBe(0);
  });

  it("leaves another business out of the download", async () => {
    await db().collection("partners").insertOne({ businessId: new mongoose.Types.ObjectId(), name: "Other business" });
    expect((await save("download")).join("")).not.toContain("Other business");
    expect((await save("full")).join("")).toContain("Other business");
  });

  it("finds secrets at any depth", () => {
    const id = new mongoose.Types.ObjectId();
    expect(withoutSecrets({ id, a: [{ tokenHash: "x", b: 1 }], password: "x", contentHash: "kept", at: new Date(0) })).toEqual({
      id,
      a: [{ b: 1 }],
      contentHash: "kept",
      at: new Date(0),
    });
  });
});

describe("the commands", () => {
  const root = process.cwd();
  const script = (name: string, args: string[], env: Record<string, string> = {}) =>
    run(process.execPath, [path.join(root, "node_modules", "tsx", "dist", "cli.mjs"), path.join(root, "scripts", name), ...args], {
      cwd: root,
      env: { ...process.env, ...env },
    });

  it("save a file and put it back, only when told clearly", async () => {
    const file = path.join(dir, "all.jsonl");
    const before = await everything();
    expect((await script("backup.ts", [`--out=${file}`])).stdout).toContain("Keep this file private");
    await expect(script("backup.ts", [`--out=${file}`])).rejects.toMatchObject({ stderr: expect.stringContaining("already exists") });
    expect((await readBackup(from((await readFile(file, "utf8")).split("\n")))).kind).toBe("full");

    await expect(script("restore.ts", [file])).rejects.toMatchObject({ stderr: expect.stringContaining("--replace") });
    await expect(script("restore.ts", [file, "--replace", "--confirm=other"])).rejects.toMatchObject({
      stderr: expect.stringContaining("Nothing was changed"),
    });
    await expect(script("restore.ts", [file, "--force"])).rejects.toMatchObject({ stderr: expect.stringContaining("Unknown option") });
    expect(await everything()).toEqual(before);

    await writeFile(path.join(dir, "bad.jsonl"), "not a backup");
    await expect(script("restore.ts", [path.join(dir, "bad.jsonl"), "--replace"])).rejects.toMatchObject({
      stderr: expect.stringContaining("not a backup"),
    });
    expect(await everything()).toEqual(before);

    await db().collection("partners").deleteMany({});
    expect((await script("restore.ts", [file, "--replace"])).stdout).toContain("partners: 1");
    expect(await everything()).toEqual(before);
  }, 120_000);
});

describe("CSV files", () => {
  it("can be made for every name on the screen, and no other", async () => {
    for (const { key } of CSV_EXPORTS) {
      expect(await buildCsv(ctx, key, new URLSearchParams("period=all")), key).toMatch(/^\uFEFF\S/);
    }
    expect(await buildCsv(ctx, "users", new URLSearchParams())).toBeNull();
    expect(await buildCsv(ctx, "constructor", new URLSearchParams())).toBeNull();
  });

  it("holds amounts in rupees, marks void rows and never a formula", async () => {
    const csv = (await buildCsv(ctx, "expenses", new URLSearchParams()))!;
    const rows = parseCsvTable(csv, ["Description", "Amount", "Paid personally by", "Void", "Void reason"]);
    expect(rows.map((r) => r.values)).toEqual([
      { Description: "'=HYPERLINK(1)", Amount: "1234.56", "Paid personally by": "রবি Ravi", Void: "no", "Void reason": "" },
      { Description: 'ভ্যান ভাড়া, "দুই দিন"', Amount: "1234.56", "Paid personally by": "", Void: "yes", "Void reason": "Twice" },
    ]);
  });

  it("follows the filter of the list", async () => {
    const rows = async (query: string) =>
      parseCsvTable((await buildCsv(ctx, "expenses", new URLSearchParams(query)))!, ["Number"]).length;
    expect(await rows("category=staff")).toBe(0);
    expect(await rows("period=last_month")).toBe(0);
    expect(await rows(`from=${today}&to=${today}&category=transport`)).toBe(2);
  });
});
