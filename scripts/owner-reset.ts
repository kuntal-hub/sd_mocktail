/**
 * pnpm owner:reset
 *
 * Recovers the owner's access (SEC-10): sets a new password, switches two-step sign-in off and signs
 * the owner out on every device. Whoever can run this already controls the server and database.
 */
import { loadEnvFiles } from "./lib/load-env";
import { ask, askNewPassword, requireTerminal } from "./lib/prompt";

loadEnvFiles();

async function main(): Promise<void> {
  const { getEnv } = await import("../src/lib/env");
  const { OWNER_PASSWORD_MIN } = await import("../src/modules/users/schema");
  const { disconnectDb } = await import("../src/lib/db/mongoose");
  const { getBusinessContext } = await import("../src/modules/business/queries");
  const { ownerExists } = await import("../src/modules/users/queries");
  const { resetOwner } = await import("../src/modules/users/service");

  try {
    const env = getEnv();
    requireTerminal();
    const ctx = await getBusinessContext();
    if (!(await ownerExists(ctx))) {
      throw new Error("There is no owner yet. Run `pnpm owner:create` first.");
    }
    console.log(`Database "${env.mongodbDb}" (APP_ENV=${env.appEnv}).`);
    console.log("This sets a new password, turns two-step sign-in off and signs the owner out everywhere.");
    if ((await ask("Type RESET to continue: ")).trim() !== "RESET") {
      console.log("Stopped. Nothing was changed.");
      return;
    }
    const password = await askNewPassword(OWNER_PASSWORD_MIN);
    const { email } = await resetOwner(ctx, password);
    console.log(`Done. Sign in as ${email} at ${env.appUrl}/admin/sign-in`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}

void main();
