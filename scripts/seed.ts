/**
 * pnpm seed
 *
 * Creates the business record and its settings (FUT-01), then the starting data in lib/seed-steps.ts.
 * This is real starting data, not demo data, so it is safe to run in production and safe to run more
 * than once (D-024). `--demo` also adds labelled sample pictures for development, marked isDemo: true.
 * The demo flag is refused when APP_ENV=production (HON-06).
 */
import { loadEnvFiles } from "./lib/load-env";

loadEnvFiles();

async function main(): Promise<void> {
  const { assertDemoAllowed } = await import("../src/lib/demo-guard");
  const { getEnv, EnvError } = await import("../src/lib/env");
  const { disconnectDb } = await import("../src/lib/db/mongoose");
  const { ensureBusiness } = await import("../src/modules/business/service");
  const { runSeedSteps } = await import("./lib/seed-steps");

  const args = new Set(process.argv.slice(2));
  try {
    const env = getEnv();
    if (args.has("--demo")) {
      assertDemoAllowed(env.appEnv);
    }
    console.log(`Seeding database "${env.mongodbDb}" (APP_ENV=${env.appEnv})…`);
    const result = await ensureBusiness();
    console.log(
      result.created
        ? `Created the business and its settings (id ${result.businessId.toHexString()}).`
        : `The business already exists (id ${result.businessId.toHexString()}). Nothing changed.`,
    );
    await runSeedSteps({ businessId: result.businessId });
    if (args.has("--demo")) {
      const { addSamplePictures } = await import("./sample-pictures");
      console.log(`Sample pictures: ${await addSamplePictures({ businessId: result.businessId })} added.`);
    }
  } catch (error) {
    if (error instanceof EnvError) {
      console.error(error.message);
    } else {
      console.error(error instanceof Error ? error.message : error);
    }
    process.exitCode = 1;
  } finally {
    await disconnectDb();
  }
}

void main();
