import type { MetadataRoute } from "next";
import { POSTS } from "@/lib/content/posts";
import { siteUrl } from "@/lib/site-url";

/**
 * The marketing site only. Storefronts are left out on purpose: each belongs
 * to a truck, and listing one would publish a vendor's page under our domain
 * without them asking.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const now = new Date();

  const pages: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
    { path: "", priority: 1, changeFrequency: "weekly" },
    { path: "/pricing", priority: 0.8, changeFrequency: "monthly" },
    { path: "/faq", priority: 0.7, changeFrequency: "monthly" },
    { path: "/blog", priority: 0.6, changeFrequency: "weekly" },
    { path: "/legal", priority: 0.2, changeFrequency: "yearly" },
  ];

  return [
    ...pages.map((p) => ({
      url: `${base}${p.path}`,
      lastModified: now,
      changeFrequency: p.changeFrequency,
      priority: p.priority,
    })),
    ...POSTS.map((post) => ({
      url: `${base}/blog/${post.slug}`,
      // The post's own date, not today: claiming everything changed this
      // morning is how a sitemap stops being believed.
      lastModified: new Date(`${post.date}T12:00:00Z`),
      changeFrequency: "yearly" as const,
      priority: 0.5,
    })),
  ];
}
