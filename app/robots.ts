import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

/**
 * The marketing pages are the only thing here meant to be found.
 *
 * Everything else is disallowed deliberately: the dashboard is behind auth and
 * would only waste crawl budget, and a storefront belongs to a truck that
 * never asked to be indexed under our domain. Crawlers honour this by
 * convention, not by force -- it is not access control, which is what
 * requireTruckAccess is for.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/dashboard/", "/api/", "/sign-in", "/sign-up", "/invite/"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
