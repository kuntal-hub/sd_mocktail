/**
 * Started by Playwright (playwright.config.ts → webServer). Self-contained, no accounts needed:
 * 1. starts a throwaway in-memory MongoDB replica set;
 * 2. creates the business record (pnpm seed logic);
 * 3. builds the app with that database and starts the production server on port 3100
 *    with APP_ENV=test, console email and local storage (D-008).
 * Set E2E_SKIP_BUILD=1 to reuse the last build while iterating on tests.
 */
import { spawn } from "node:child_process";
import { startReplicaSet } from "./lib/memory-db";

const PORT = process.env.E2E_PORT ?? "3100";

function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: "inherit", shell: process.platform === "win32" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(" ")} exited with ${code}`))));
  });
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
    NEXT_TELEMETRY_DISABLED: "1",
  };
  Object.assign(process.env, env);

  const { ensureBusiness } = await import("../src/modules/business/service");
  const { disconnectDb } = await import("../src/lib/db/mongoose");
  await ensureBusiness();
  await disconnectDb();

  if (process.env.E2E_SKIP_BUILD !== "1") {
    await run("pnpm", ["exec", "next", "build"], { ...env, NODE_ENV: "production" });
  }
  const server = spawn("pnpm", ["exec", "next", "start", "-p", PORT], {
    env: { ...env, NODE_ENV: "production" },
    stdio: "inherit",
    shell: process.platform === "win32",
  });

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
