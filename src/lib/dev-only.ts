/**
 * Pages that exist only for development and review: the component gallery (D-045). The proxy answers
 * 404 for them when APP_ENV=production.
 */
const DEV_ONLY = [/^\/(en|bn)\/dev(\/|$)/];

export function isDevOnlyPath(pathname: string): boolean {
  return DEV_ONLY.some((re) => re.test(pathname));
}
