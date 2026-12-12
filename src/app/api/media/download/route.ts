import { NextRequest, NextResponse } from "next/server";

/**
 * Safe media download & same-origin streaming endpoint for Riwaq Audio & Video files.
 * Strictly allows ONLY:
 *  - Local relative paths under `/api/files/` or `/uploads/`
 *  - Our Vercel Blob CDN URLs (`*.public.blob.vercel-storage.com`)
 *
 * Ensures iOS Safari & Android Chrome actually SAVE files to the phone's Downloads/Files
 * with clean Arabic filenames (`Content-Disposition: attachment`) instead of opening a player tab,
 * AND allows CORS-safe in-app offline caching (`?inline=1`).
 */

function isAllowedMediaUrl(raw: string): boolean {
  if (raw.startsWith("/api/files/") || raw.startsWith("/uploads/")) {
    return !raw.includes("..");
  }
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    return u.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

function sanitizeDownloadFilename(rawName: string, fallbackExt: string): string {
  const cleaned = rawName
    .replace(/[\\/:*?"<>|\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  const base = cleaned || "riwaq-lesson";
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base;
  return `${base}${fallbackExt}`;
}

function inferExtFromPath(rawUrl: string, fallback: string): string {
  try {
    const pathname = rawUrl.startsWith("http")
      ? new URL(rawUrl).pathname
      : rawUrl.split("?")[0] ?? "";
    const match = pathname.toLowerCase().match(/\.[a-z0-9]{2,5}$/);
    return match ? match[0] : fallback;
  } catch {
    return fallback;
  }
}

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url")?.trim() ?? "";
  const rawName = request.nextUrl.searchParams.get("name")?.trim() ?? "";
  const inline = request.nextUrl.searchParams.get("inline") === "1";
  const kind = request.nextUrl.searchParams.get("kind") === "video" ? "video" : "audio";

  if (!rawUrl || !isAllowedMediaUrl(rawUrl)) {
    return NextResponse.json(
      { error: "رابط الملف غير مسموح به للتنزيل" },
      { status: 400 }
    );
  }

  const ext = inferExtFromPath(rawUrl, kind === "video" ? ".mp4" : ".mp3");
  const safeFilename = sanitizeDownloadFilename(rawName || "riwaq-lesson", ext);

  // Local `/api/files/...` paths already support `?download=1&name=...` natively!
  if (rawUrl.startsWith("/api/files/")) {
    const target = new URL(rawUrl, request.nextUrl.origin);
    if (!inline) {
      target.searchParams.set("download", "1");
      target.searchParams.set("name", safeFilename);
    }
    return NextResponse.redirect(target);
  }

  // Stream from Vercel Blob (or local static `/uploads/...`) with proper attachment header
  const upstreamUrl = rawUrl.startsWith("/")
    ? new URL(rawUrl, request.nextUrl.origin).toString()
    : rawUrl;

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: request.headers.get("range")
        ? { Range: request.headers.get("range")! }
        : undefined,
    });

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: "تعذّر الوصول إلى الملف المطلوب" },
        { status: upstream.status }
      );
    }

    const headers = new Headers();
    const contentType =
      upstream.headers.get("content-type") ||
      (kind === "video" ? "video/mp4" : "audio/mpeg");
    headers.set("Content-Type", contentType);

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);

    const contentRange = upstream.headers.get("content-range");
    if (contentRange) headers.set("Content-Range", contentRange);

    const acceptRanges = upstream.headers.get("accept-ranges");
    if (acceptRanges) headers.set("Accept-Ranges", acceptRanges);

    headers.set("Cache-Control", "public, max-age=86400");
    const encoded = encodeURIComponent(safeFilename);
    const asciiFallback = kind === "video" ? `riwaq-video${ext}` : `riwaq-audio${ext}`;
    headers.set(
      "Content-Disposition",
      inline
        ? `inline; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`
        : `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`
    );

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch (err) {
    console.error("Media download proxy error:", err);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحضير الملف للتنزيل" },
      { status: 502 }
    );
  }
}
