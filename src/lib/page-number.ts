/** `?page=` from the address bar: a whole number from 1, anything else is page 1. */
export function pageNumber(value: string | string[] | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}
