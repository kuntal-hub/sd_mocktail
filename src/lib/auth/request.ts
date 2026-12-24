import { isIP } from "node:net";

export interface RequestInfo {
  ip: string | null;
  userAgent: string | null;
}

/**
 * The visitor's address for rate limits. A visitor can send their own X-Forwarded-For, and proxies
 * add to its end, so only the last entry (written by the server in front of us) is used.
 */
export function requestInfo(headers: Headers): RequestInfo {
  const last = headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "";
  return {
    ip: isIP(last) ? last : null,
    userAgent: headers.get("user-agent"),
  };
}
