import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { sniffType } from "@/core/media";
import {
  assertValidStorageKey,
  type PutOptions,
  type StorageProvider,
  type StoredObject,
  type UploadRequest,
  type UploadTicket,
  type Visibility,
} from "./types";

/**
 * Development storage: files in the git-ignored `.local-storage/` folder, served by
 * /api/dev-storage/… . Refused when APP_ENV=production (ENV-03); production uses Cloudinary.
 */
export const LOCAL_STORAGE_DIR = ".local-storage";
export const DEV_STORAGE_ROUTE = "/api/dev-storage";

export function localFilePath(root: string, key: string, visibility: Visibility): string {
  assertValidStorageKey(key);
  return path.join(root, LOCAL_STORAGE_DIR, visibility, ...key.split("/"));
}

export function signLocalUrl(key: string, expiresAt: number, secret: string): string {
  return createHmac("sha256", secret).update(`${key}:${expiresAt}`).digest("base64url");
}

export function verifyLocalSignature(
  key: string,
  expiresAt: number,
  signature: string,
  secret: string,
  now: number = Date.now(),
): boolean {
  if (!Number.isSafeInteger(expiresAt) || expiresAt * 1000 < now) return false;
  const expected = Buffer.from(signLocalUrl(key, expiresAt, secret));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const UPLOAD_SECONDS = 10 * 60;

/** What an upload signature covers. The prefix keeps it from doubling as a link to read the file. */
export const uploadScope = (key: string, visibility: Visibility, maxBytes: number) =>
  `upload:${visibility}:${maxBytes}:${key}`;

export function createLocalProvider(options: { root?: string; secret: string; baseUrl?: string }): StorageProvider {
  const root = options.root ?? process.cwd();
  const base = `${options.baseUrl ?? ""}${DEV_STORAGE_ROUTE}`;

  return {
    name: "local",
    async put(body: Uint8Array, put: PutOptions): Promise<StoredObject> {
      const file = localFilePath(root, put.key, put.visibility);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, body, { flag: "wx" }); // never overwrite an existing key
      return { key: put.key, visibility: put.visibility, contentType: put.contentType, bytes: body.byteLength };
    },
    publicUrl(key: string): string {
      assertValidStorageKey(key);
      return `${base}/${key}`;
    },
    async signedUrl(key: string, expiresInSeconds: number): Promise<string> {
      assertValidStorageKey(key);
      const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
      const sig = signLocalUrl(key, exp, options.secret);
      return `${base}/${key}?exp=${exp}&sig=${sig}`;
    },
    async delete(key: string, visibility: Visibility): Promise<void> {
      await rm(localFilePath(root, key, visibility), { force: true });
    },
    async read(key: string, visibility: Visibility): Promise<Uint8Array | null> {
      try {
        return new Uint8Array(await readFile(localFilePath(root, key, visibility)));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async createUpload({ key, visibility, maxBytes }: UploadRequest): Promise<UploadTicket> {
      assertValidStorageKey(key);
      const exp = Math.floor(Date.now() / 1000) + UPLOAD_SECONDS;
      const sig = signLocalUrl(uploadScope(key, visibility, maxBytes), exp, options.secret);
      return {
        url: `${base}/${key}`,
        fields: { exp: String(exp), max: String(maxBytes), visibility, sig },
      };
    },
    async inspect(key: string, visibility: Visibility) {
      try {
        const body = await readFile(localFilePath(root, key, visibility));
        return { bytes: body.byteLength, contentType: sniffType(body) ?? "application/octet-stream" };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
  };
}
