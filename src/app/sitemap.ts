import type { MetadataRoute } from "next";
import { db } from "@/db";
import { books, curriculumNodes, scholars, sciences } from "@/db/schema";
import { siteUrl } from "@/lib/site-url";

// Built on request (the database is not reachable at build time).
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [bookRows, nodeRows, scienceRows, scholarRows] = await Promise.all([
    db.select({ slug: books.slug, updatedAt: books.updatedAt }).from(books),
    db.select({ slug: curriculumNodes.slug }).from(curriculumNodes),
    db.select({ slug: sciences.slug }).from(sciences),
    db.select({ slug: scholars.slug }).from(scholars),
  ]);
  const page = (path: string, priority: number, lastModified?: Date): MetadataRoute.Sitemap[number] => ({
    url: `${base}${path}`,
    priority,
    ...(lastModified ? { lastModified } : {}),
  });
  const enc = (s: string) => encodeURIComponent(s);
  return [
    page("/", 1),
    page("/tree", 0.9),
    page("/sciences", 0.7),
    page("/scholars", 0.6),
    page("/about", 0.4),
    ...bookRows.map((b) => page(`/books/${enc(b.slug)}`, 0.9, b.updatedAt ?? undefined)),
    ...nodeRows.map((n) => page(`/tree/${enc(n.slug)}`, 0.7)),
    ...scienceRows.map((s) => page(`/sciences/${enc(s.slug)}`, 0.6)),
    ...scholarRows.map((s) => page(`/scholars/${enc(s.slug)}`, 0.5)),
  ];
}
