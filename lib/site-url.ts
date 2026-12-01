/**
 * The site's public origin, for absolute URLs that must be right when nobody
 * is making a request -- robots.txt, the sitemap, link previews.
 *
 * Prefers the configured address, because that is the one with the real
 * domain on it. VERCEL_PROJECT_PRODUCTION_URL is the fallback so a deploy
 * without the variable still emits its own address rather than localhost.
 */
export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;

  return "http://localhost:3000";
}
