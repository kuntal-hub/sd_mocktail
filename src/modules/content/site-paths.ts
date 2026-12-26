/** Public pages that can be in a menu, in menu order (PUB-18). The desktop bar shows the first six that have content. */
export const SITE_PATHS = {
  services: "/services",
  catering: "/catering",
  packages: "/packages",
  gallery: "/gallery",
  themes: "/themes",
  contact: "/contact",
  about: "/about",
  reviews: "/reviews",
  compare: "/compare",
  team: "/team",
  areas: "/service-areas",
  faq: "/faq",
} as const;
export type SiteNavKey = keyof typeof SITE_PATHS;
