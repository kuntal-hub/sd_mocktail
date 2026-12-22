import type { AppEnvName } from "./env";

/**
 * Development sample data is marked isDemo: true and is never created in production (D-024, HON-06).
 * Every script or service that writes demo rows calls this first.
 */
export class DemoDataRefusedError extends Error {
  constructor() {
    super("Demo data is not allowed when APP_ENV=production. Nothing was written.");
    this.name = "DemoDataRefusedError";
  }
}

export function assertDemoAllowed(appEnv: AppEnvName): void {
  if (appEnv === "production") throw new DemoDataRefusedError();
}
