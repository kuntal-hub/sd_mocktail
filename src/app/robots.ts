import type { MetadataRoute } from "next";

/** Search engines may read the live public website only: no panels, and nothing of a test or demo copy (PUB-19). */
export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL || "http://localhost:3000";
  if (process.env.APP_ENV !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/en/account", "/bn/account", "/en/vendor", "/bn/vendor"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
