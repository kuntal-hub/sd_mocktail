import type { Locale } from "@/lib/i18n/routing";
import type { SiteProfile } from "./site";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** LocalBusiness facts for search engines (PUB-19): only what the owner filled in, nothing assumed. */
export function localBusiness(profile: SiteProfile, locale: Locale): Record<string, unknown> {
  const base = process.env.APP_URL || "http://localhost:3000";
  const open = profile.hours.filter((h) => !h.closed);
  return {
    "@type": "LocalBusiness",
    "@id": `${base}/#business`,
    name: profile.name[locale],
    url: `${base}/${locale}`,
    image: `${base}/${locale}/opengraph-image.png`,
    ...(profile.phone ? { telephone: profile.phone } : {}),
    ...(profile.email ? { email: profile.email } : {}),
    ...(profile.address[locale] ? { address: { "@type": "PostalAddress", streetAddress: profile.address[locale], addressCountry: "IN" } } : {}),
    ...(profile.geo ? { geo: { "@type": "GeoCoordinates", latitude: profile.geo.lat, longitude: profile.geo.lng } } : {}),
    ...(profile.mapUrl ? { hasMap: profile.mapUrl } : {}),
    ...(open.length > 0
      ? { openingHoursSpecification: open.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: DAYS[h.day], opens: h.open, closes: h.close })) }
      : {}),
    ...(profile.social.length > 0 ? { sameAs: profile.social.map((s) => s.url) } : {}),
  };
}
