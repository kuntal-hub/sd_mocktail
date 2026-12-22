import { existsSync } from "node:fs";

/**
 * Scripts run outside Next.js, so they load .env.local and .env themselves, in the same order of
 * precedence as Next: values already set in the shell win, then .env.local, then .env.
 */
export function loadEnvFiles(): void {
  for (const file of [".env.local", ".env"]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}
