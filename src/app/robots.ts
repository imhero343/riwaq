import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Private areas and the personal reader stay out of search results.
        disallow: ["/admin", "/api/", "/account", "/review", "/login", "/register", "/offline", "/books/*/read"],
      },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
