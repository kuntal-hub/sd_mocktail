/** Digits as people type them, Bengali ones included; anything else is left out. "" when there are none. */
export const typedNumber = (text: string): string =>
  text
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/\D/g, "")
    .slice(0, 6);
