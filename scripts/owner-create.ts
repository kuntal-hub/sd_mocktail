/**
 * pnpm owner:create
 *
 * Creates the one owner account (SEC-10). Asks for the name, email and password here in the
 * terminal; there is no web page that can do this. Refuses if an owner already exists.
 */
import { loadEnvFiles } from "./lib/load-env";
import { ask, askNewPassword, requireTerminal } from "./lib/prompt";

loadEnvFiles();

async function main(): Promise<void> {
  const { getEnv } = await import("../src/lib/env");
  const { OWNER_PASSWORD_MIN } = await import("../src/modules/users/schema");
  const { disconnectDb } = await import("../src/lib/db/mongoose");
  const { ensureBusiness } = await import("../src/modules/business/service");
  const { ownerExists } = await import("../src/modules/users/queries");
  const { createOwner } = await import("../src/modules/users/service");
  const { email: emailSchema } = await import("../src/core/validation");

  try {
    const env = getEnv();
    requireTerminal();
    const { businessId } = await ensureBusiness();
    if (await ownerExists({ businessId })) {
      throw new Error("An owner already exists. Use `pnpm owner:reset` to recover access.");
    }
    console.log(`Creating the owner in database "${env.mongodbDb}" (APP_ENV=${env.appEnv}).`);
    const name = (await ask("Owner's name: ")).trim();
    if (!name) throw new Error("A name is needed. Nothing was created.");
    const parsed = emailSchema.safeParse(await ask("Email for signing in: "));
    if (!parsed.success) throw new Error("That is not an email address. Nothing was created.");
    const password = await askNewPassword(OWNER_PASSWORD_MIN);
    await createOwner({ businessId }, { name, email: parsed.data, password });
    console.log(`Done. Sign in at ${env.appUrl}/admin/sign-in`);
    console.log("Then switch on two-step sign-in under Security & Permissions.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}

void main();
