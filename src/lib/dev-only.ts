/**
 * Pages that exist only for development and review: the component gallery and, until Phase 2 adds
 * owner sign-in, the brand preview (D-045). The proxy answers 404 for them when APP_ENV=production.
 */
const DEV_ONLY = [/^\/admin\/brand-preview(\/|$)/, /^\/(en|bn)\/dev(\/|$)/];

export function isDevOnlyPath(pathname: string): boolean {
  return DEV_ONLY.some((re) => re.test(pathname));
}
