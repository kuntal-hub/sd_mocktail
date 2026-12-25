/** Public pages that can be in a menu, in menu order (PUB-18). Packages and the builders join when they exist. */
export const SITE_PATHS = {
  services: "/services",
  catering: "/catering",
  gallery: "/gallery",
  themes: "/themes",
  about: "/about",
  contact: "/contact",
  reviews: "/reviews",
  team: "/team",
  areas: "/service-areas",
  faq: "/faq",
} as const;
export type SiteNavKey = keyof typeof SITE_PATHS;
