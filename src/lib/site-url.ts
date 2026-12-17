/** The site's public address (for sitemaps and share previews). */
export function siteUrl(): string {
  const explicit = process.env.APP_URL;
  if (explicit && !explicit.includes("example.com")) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}
