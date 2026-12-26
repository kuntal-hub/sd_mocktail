/**
 * Started by Playwright (playwright.config.ts → webServer). Self-contained, no accounts needed:
 * 1. starts a throwaway in-memory MongoDB replica set;
 * 2. creates the business record and the starting data (pnpm seed logic, lib/seed-steps.ts);
 * 3. builds the app with that database and starts the production server on port 3100
 *    with APP_ENV=test, console email and local storage (D-008);
 * 4. reads the console emails from the app's output and serves them on port 3101, so tests can fetch
 *    sign-in codes without the app having a test-only route.
 * Set E2E_SKIP_BUILD=1 to reuse the last build while iterating on tests.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { E2E_OWNER, OUTBOX_PORT } from "../e2e/helpers/server-config";
import { startReplicaSet } from "./lib/memory-db";
import { keepSeed, readSeed, restoreSeed } from "./lib/seed-snapshot";
import { runSeedSteps } from "./lib/seed-steps";
import { addSamplePictures } from "./sample-pictures";

const PORT = process.env.E2E_PORT ?? "3100";

function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: "inherit", shell: process.platform === "win32" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(" ")} exited with ${code}`))));
  });
}

/** Collects the blocks printed by src/lib/email/console.ts, newest last, by address. */
function startOutbox(output: NodeJS.ReadableStream) {
  const mails = new Map<string, string[]>();
  let block: string[] | null = null;
  createInterface({ input: output }).on("line", (line) => {
    if (line.includes("email (console, not sent)")) {
      block = [];
    } else if (block && /^─+$/.test(line.trim())) {
      const to = block.find((l) => l.startsWith("To:"))?.slice(3).trim();
      if (to) mails.set(to, [...(mails.get(to) ?? []), block.join("\n")]);
      block = null;
    } else if (block) {
      block.push(line);
    } else {
      console.log(line);
    }
  });
  return createServer((req, res) => {
    const to = new URL(req.url ?? "/", "http://localhost").searchParams.get("to") ?? "";
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(mails.get(to) ?? []));
  }).listen(OUTBOX_PORT, "127.0.0.1");
}

async function main(): Promise<void> {
  const replSet = await startReplicaSet();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    APP_ENV: "test",
    MONGODB_URI: replSet.getUri(),
    MONGODB_DB: "sd_mocktail_e2e",
    BETTER_AUTH_SECRET: "e2e-test-secret-e2e-test-secret-e2e-test",
    BETTER_AUTH_URL: `http://localhost:${PORT}`,
    APP_URL: `http://localhost:${PORT}`,
    EMAIL_PROVIDER: "console",
    STORAGE_PROVIDER: "local",
    AI_PROVIDER: "none",
    // For looking at the idea screens: a stand-in for Google on this computer, never the real service.
    ...(process.env.E2E_AI_URL ? { AI_PROVIDER: "gemini", GEMINI_API_KEY: "stand-in", GEMINI_MODEL: "stand-in", GOOGLE_GEMINI_BASE_URL: process.env.E2E_AI_URL } : {}),
    NEXT_TELEMETRY_DISABLED: "1",
  };
  Object.assign(process.env, env);

  const { ensureBusiness } = await import("../src/modules/business/service");
  const { Business, Settings } = await import("../src/modules/business/model");
  const { disconnectDb } = await import("../src/lib/db/mongoose");
  const { createOwner } = await import("../src/modules/users/service");
  const { businessId } = await ensureBusiness();
  await createOwner({ businessId }, E2E_OWNER);
  await runSeedSteps({ businessId });
  const skipBuild = process.env.E2E_SKIP_BUILD === "1";
  // Pages prepared by the last build name the documents of the last build.
  if (!skipBuild || !(await restoreSeed())) await addSamplePictures({ businessId });
  // What the owner would type in: how customers pay, and rewards for bringing a friend (both start empty or off).
  await Business.updateOne({ _id: businessId }, { $set: { upiId: "sdtest@okbank", upiName: "SD Test" } });
  await Settings.updateOne({ businessId }, { $set: { referral: { enabled: true, rewardKind: "payout", rewardPaise: 50_000 } } });
  const seed = await readSeed();
  await disconnectDb();

  if (!skipBuild) {
    // E2E_DEBUG_BUILD=1 shows the full text of errors in prepared pages; never test the site on such a build.
    const debug = process.env.E2E_DEBUG_BUILD === "1" ? ["--debug-prerender"] : [];
    await run("pnpm", ["exec", "next", "build", ...debug], { ...env, NODE_ENV: "production" });
    await keepSeed(seed);
  }
  const server = spawn("pnpm", ["exec", "next", "start", "-p", PORT], {
    env: { ...env, NODE_ENV: "production" },
    stdio: ["inherit", "pipe", "inherit"],
    shell: process.platform === "win32",
  });
  startOutbox(server.stdout);

  const shutdown = async () => {
    server.kill();
    await replSet.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
  server.on("exit", (code) => {
    void replSet.stop().finally(() => process.exit(code ?? 0));
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
