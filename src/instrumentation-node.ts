import { EnvError, getEnv } from "@/lib/env";

/**
 * Validates every environment setting when the server starts. A missing or wrong value stops the
 * server with a plain list of problems instead of answering every request with an error
 * (HOST-05, D-082). Skipped during `next build`, which does not need runtime secrets.
 */
if (process.env.NEXT_PHASE !== "phase-production-build") {
  try {
    getEnv();
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    console.error(`\n${error.message}\n`);
    process.exit(1);
  }

  // Load the sign-in and database code now. Otherwise the first visitor to press a button waits
  // several seconds for it, and everyone else's page waits too. A database that is not up yet is
  // only reported: each request connects again by itself.
  const started = Date.now();
  try {
    const { getAuth } = await import("@/lib/auth/server");
    await getAuth();
    console.log(`sign-in and database ready in ${Date.now() - started} ms`);
  } catch (error) {
    console.warn(`start-up warm-up skipped: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}
