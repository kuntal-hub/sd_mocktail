import { createHash } from "node:crypto";
import { type Env, getEnv } from "@/lib/env";
import { createCloudinaryProvider } from "./cloudinary";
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
      return createCloudinaryProvider(env.storage);
  }
}

let provider: StorageProvider | null = null;

export function getStorage(): StorageProvider {
  provider ??= createStorageProvider(getEnv());
  return provider;
}
