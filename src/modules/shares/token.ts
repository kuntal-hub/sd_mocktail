import "server-only";
import { createHash, randomBytes } from "node:crypto";

export const newShareToken = (): string => randomBytes(32).toString("base64url");

/** The address holds 256 random bits, so a plain hash cannot be guessed back. */
export const hashShareToken = (token: string): string => createHash("sha256").update(`share:${token}`).digest("hex");
