import { createHash } from "node:crypto";
import { type Env, getEnv } from "@/lib/env";
import { createLocalProvider } from "./local";
import type { StorageProvider } from "./types";

export * from "./types";

/** A separate key for signing local file links, derived from the auth secret. */
export function storageSigningSecret(authSecret: string): string {
  return createHash("sha256").update(`storage:${authSecret}`).digest("hex");
}

export function createStorageProvider(env: Pick<Env, "storage" | "authSecret">): StorageProvider {
  switch (env.storage.provider) {
    case "local":
      return createLocalProvider({ secret: storageSigningSecret(env.authSecret) });
    case "cloudinary":
      // Built in Phase 2 together with signed browser uploads (SEC-07), when a Cloudinary account
      // exists to verify it against. Until then this is a clear configuration error, not a fake.
      throw new Error(
        "STORAGE_PROVIDER=cloudinary is not available yet (added in Phase 2). Use STORAGE_PROVIDER=local in development.",
      );
  }
}

let provider: StorageProvider | null = null;

export function getStorage(): StorageProvider {
  provider ??= createStorageProvider(getEnv());
  return provider;
}
