import type { AppEnvName } from "@/lib/env";

/** Whether every server in a MongoDB address is this computer. An address that cannot be read is not. */
export function isLocalDatabase(uri: string): boolean {
  const hosts = /^mongodb:\/\/(?:[^@/]*@)?([^/?]+)/.exec(uri)?.[1];
  if (!hosts) return false; // also mongodb+srv, which is always somewhere else
  return hosts.split(",").every((host) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host));
}

export interface RestoreRequest {
  appEnv: AppEnvName;
  uri: string;
  dbName: string;
  /** Records already in the database, temporary ones aside. */
  existing: number;
  /** --replace */
  replace: boolean;
  /** --confirm=<name> */
  confirm: string | null;
}

/**
 * Why a restore must not run, or null when it may. A live or remote database has to be named, so
 * the wrong settings file can never be enough on its own; one with data also needs --replace.
 */
export function restoreRefusal({ appEnv, uri, dbName, existing, replace, confirm }: RestoreRequest): string | null {
  const live = appEnv === "production" || !isLocalDatabase(uri);
  if (confirm !== null && confirm !== dbName) {
    return `--confirm says "${confirm}", but the settings point to the database "${dbName}".`;
  }
  if (live && confirm === null) {
    const what = appEnv === "production" ? "the PRODUCTION database" : "a database on another computer";
    return `This is ${what}: "${dbName}". To restore into it, add --confirm=${dbName}`;
  }
  if (existing > 0 && !replace) {
    return `The database "${dbName}" already holds ${existing} records. To delete ALL of them and put the backup in their place, add --replace`;
  }
  return null;
}
