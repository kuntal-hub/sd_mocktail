/**
 * Indian mobile number to E.164 "+91XXXXXXXXXX". Accepts spaces, dashes, a leading 0, 91 or +91.
 * On its own, so that a phone field in the browser does not bring Zod along.
 */
export function normaliseIndianMobile(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const m = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(digits);
  return m ? `+91${m[1]}` : null;
}
