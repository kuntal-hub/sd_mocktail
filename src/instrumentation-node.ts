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
}
