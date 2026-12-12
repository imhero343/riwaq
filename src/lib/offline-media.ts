/**
 * Riwaq In-App Offline Media Manager (Audio & Video) + Device (Phone) Download Helpers.
 *
 * Uses the browser Cache Storage API (`riwaq-offline-media-v1`, preserved by `public/sw.js`)
 * to store full audio/video blobs directly inside the PWA/Web App so students can listen &
 * watch 100% OFFLINE inside `/downloads` or inside book lessons, AND can also export/save
 * any audio or direct video directly to their phone's Downloads/Files folder.
 */

export const OFFLINE_MEDIA_CACHE = "riwaq-offline-media-v1";
const OFFLINE_MEDIA_INDEX_KEY = "riwaq-offline-media-index-v1";
export const OFFLINE_MEDIA_CHANGED_EVENT = "riwaq-offline-media-changed";

export type OfflineMediaKind = "audio" | "video";

export interface OfflineMediaRecord {
  id: string; // e.g. "audio:15" | "video:42"
  kind: OfflineMediaKind;
  itemId: number;
  mediaUrl: string; // canonical resolved URL
  title: string;
  teacherName?: string | null;
  teacherTitle?: string | null;
  bookTitle?: string | null;
  bookSlug?: string | null;
  topicTitle?: string | null;
  startSeconds: number;
  endSeconds: number | null;
  durationSeconds: number | null;
  mimeType: string | null;
  sizeBytes: number;
  savedAt: number;
  notes?: string | null;
}

export interface OfflineMediaInput {
  id: string;
  kind: OfflineMediaKind;
  itemId: number;
  mediaUrl: string;
  title: string;
  teacherName?: string | null;
  teacherTitle?: string | null;
  bookTitle?: string | null;
  bookSlug?: string | null;
  topicTitle?: string | null;
  startSeconds?: number;
  endSeconds?: number | null;
  durationSeconds?: number | null;
  mimeType?: string | null;
  notes?: string | null;
}

function canonicalCacheKey(mediaUrl: string): string {
  // Always key by a clean same-origin URL so Cache Storage matches consistently online & offline
  if (typeof window === "undefined") return mediaUrl;
  return `${window.location.origin}/__riwaq_offline_media__?src=${encodeURIComponent(
    mediaUrl
  )}`;
}

function isProxyEligibleUrl(mediaUrl: string): boolean {
  if (mediaUrl.startsWith("/api/files/") || mediaUrl.startsWith("/uploads/")) {
    return true;
  }
  try {
    const u = new URL(mediaUrl);
    return (
      u.protocol === "https:" &&
      u.hostname.endsWith(".public.blob.vercel-storage.com")
    );
  } catch {
    return false;
  }
}

export function buildPhoneDownloadUrl(
  mediaUrl: string,
  title: string,
  kind: OfflineMediaKind
): string {
  if (isProxyEligibleUrl(mediaUrl)) {
    const params = new URLSearchParams({
      url: mediaUrl,
      name: title || (kind === "video" ? "riwaq-video" : "riwaq-audio"),
      kind,
    });
    return `/api/media/download?${params.toString()}`;
  }
  return mediaUrl;
}

function buildSameOriginFetchUrl(
  mediaUrl: string,
  kind: OfflineMediaKind
): string {
  if (mediaUrl.startsWith("/api/files/") || mediaUrl.startsWith("/uploads/")) {
    return mediaUrl;
  }
  if (isProxyEligibleUrl(mediaUrl)) {
    const params = new URLSearchParams({
      url: mediaUrl,
      inline: "1",
      kind,
    });
    return `/api/media/download?${params.toString()}`;
  }
  return mediaUrl;
}

function sanitizeFilename(title: string, mediaUrl: string, kind: OfflineMediaKind): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  const base = cleaned || (kind === "video" ? "riwaq-video" : "riwaq-audio");
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base;

  const fallbackExt = kind === "video" ? ".mp4" : ".mp3";
  try {
    const pathname = mediaUrl.startsWith("http")
      ? new URL(mediaUrl).pathname
      : mediaUrl.split("?")[0] ?? "";
    const match = pathname.toLowerCase().match(/\.[a-z0-9]{2,5}$/);
    return `${base}${match ? match[0] : fallbackExt}`;
  } catch {
    return `${base}${fallbackExt}`;
  }
}

function notifyOfflineChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OFFLINE_MEDIA_CHANGED_EVENT));
  }
}

export function isOfflineCacheSupported(): boolean {
  return typeof window !== "undefined" && "caches" in window;
}

export function listOfflineMedia(): OfflineMediaRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(OFFLINE_MEDIA_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is OfflineMediaRecord => Boolean(x && x.id && x.mediaUrl))
      .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
  } catch {
    return [];
  }
}

function saveIndex(records: OfflineMediaRecord[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(OFFLINE_MEDIA_INDEX_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors
  }
  notifyOfflineChange();
}

export function isMediaSavedInApp(id: string, mediaUrl?: string): boolean {
  const list = listOfflineMedia();
  return list.some(
    (item) => item.id === id || (mediaUrl ? item.mediaUrl === mediaUrl : false)
  );
}

export function getTotalOfflineMediaBytes(): number {
  const seenUrls = new Set<string>();
  let total = 0;
  for (const r of listOfflineMedia()) {
    if (seenUrls.has(r.mediaUrl)) continue;
    seenUrls.add(r.mediaUrl);
    total += r.sizeBytes || 0;
  }
  return total;
}

/**
 * Retrieve a local Blob URL from In-App Cache Storage if this media file was downloaded in-app.
 * Caller MUST call `URL.revokeObjectURL(url)` on unmount / change!
 */
export async function getOfflineMediaBlobUrl(
  mediaUrl: string
): Promise<string | null> {
  if (!isOfflineCacheSupported() || !mediaUrl) return null;
  try {
    const cache = await caches.open(OFFLINE_MEDIA_CACHE);
    const match =
      (await cache.match(canonicalCacheKey(mediaUrl))) ||
      (await cache.match(mediaUrl));
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

/**
 * Download an audio or direct video file into the Riwaq In-App Offline Cache with real progress %.
 */
export async function downloadMediaToApp(
  input: OfflineMediaInput,
  onProgress?: (pct: number, loadedBytes: number, totalBytes: number) => void,
  signal?: AbortSignal
): Promise<OfflineMediaRecord> {
  if (!isOfflineCacheSupported()) {
    throw new Error("المتصفح الحالي لا يدعم الحفظ داخل التطبيق.");
  }

  // Ask the browser nicely not to evict the student's downloaded lessons
  try {
    if (navigator.storage && typeof navigator.storage.persist === "function") {
      navigator.storage.persist().catch(() => {});
    }
  } catch {
    // ignore
  }

  const cache = await caches.open(OFFLINE_MEDIA_CACHE);
  const cacheKey = canonicalCacheKey(input.mediaUrl);

  // If the exact same underlying audio/video file was already downloaded (e.g. sibling split segment!),
  // reuse its cached bytes immediately without re-downloading!
  const existingHit = await cache.match(cacheKey);
  if (existingHit) {
    const existingBlob = await existingHit.blob();
    const record: OfflineMediaRecord = {
      id: input.id,
      kind: input.kind,
      itemId: input.itemId,
      mediaUrl: input.mediaUrl,
      title: input.title,
      teacherName: input.teacherName ?? null,
      teacherTitle: input.teacherTitle ?? null,
      bookTitle: input.bookTitle ?? null,
      bookSlug: input.bookSlug ?? null,
      topicTitle: input.topicTitle ?? null,
      startSeconds: input.startSeconds ?? 0,
      endSeconds: input.endSeconds ?? null,
      durationSeconds: input.durationSeconds ?? null,
      mimeType:
        input.mimeType ||
        existingBlob.type ||
        (input.kind === "video" ? "video/mp4" : "audio/mpeg"),
      sizeBytes: existingBlob.size,
      savedAt: Date.now(),
      notes: input.notes ?? null,
    };
    const next = [
      record,
      ...listOfflineMedia().filter((r) => r.id !== record.id),
    ];
    saveIndex(next);
    onProgress?.(100, existingBlob.size, existingBlob.size);
    return record;
  }

  const fetchUrl = buildSameOriginFetchUrl(input.mediaUrl, input.kind);
  const res = await fetch(fetchUrl, { signal });
  if (!res.ok) {
    throw new Error(`تعذّر تنزيل الملف (${res.status})`);
  }

  const totalBytes = Number(res.headers.get("content-length") ?? "0") || 0;
  const contentType =
    res.headers.get("content-type") ||
    input.mimeType ||
    (input.kind === "video" ? "video/mp4" : "audio/mpeg");

  let blob: Blob;
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const copy = new Uint8Array(value.byteLength);
        copy.set(value);
        chunks.push(copy);
        loaded += value.byteLength;
        const pct =
          totalBytes > 0
            ? Math.min(99, Math.round((loaded / totalBytes) * 100))
            : 50;
        onProgress?.(pct, loaded, totalBytes);
      }
    }
    blob = new Blob(chunks, { type: contentType });
  } else {
    blob = await res.blob();
  }

  if (blob.size === 0) {
    throw new Error("الملف المحمّل فارغ.");
  }

  const cachedResponse = new Response(blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(blob.size),
    },
  });
  await cache.put(cacheKey, cachedResponse);

  const record: OfflineMediaRecord = {
    id: input.id,
    kind: input.kind,
    itemId: input.itemId,
    mediaUrl: input.mediaUrl,
    title: input.title,
    teacherName: input.teacherName ?? null,
    teacherTitle: input.teacherTitle ?? null,
    bookTitle: input.bookTitle ?? null,
    bookSlug: input.bookSlug ?? null,
    topicTitle: input.topicTitle ?? null,
    startSeconds: input.startSeconds ?? 0,
    endSeconds: input.endSeconds ?? null,
    durationSeconds: input.durationSeconds ?? null,
    mimeType: contentType,
    sizeBytes: blob.size,
    savedAt: Date.now(),
    notes: input.notes ?? null,
  };

  const next = [
    record,
    ...listOfflineMedia().filter((r) => r.id !== record.id),
  ];
  saveIndex(next);
  onProgress?.(100, blob.size, blob.size);
  return record;
}

/**
 * Remove a saved lesson from In-App Offline Cache (safely keeping cached bytes if
 * another saved split segment still references the same underlying file).
 */
export async function removeOfflineMedia(id: string): Promise<void> {
  const current = listOfflineMedia();
  const target = current.find((r) => r.id === id);
  const remaining = current.filter((r) => r.id !== id);
  saveIndex(remaining);

  if (target && isOfflineCacheSupported()) {
    const stillUsed = remaining.some((r) => r.mediaUrl === target.mediaUrl);
    if (!stillUsed) {
      try {
        const cache = await caches.open(OFFLINE_MEDIA_CACHE);
        await cache.delete(canonicalCacheKey(target.mediaUrl));
        await cache.delete(target.mediaUrl);
      } catch {
        // ignore
      }
    }
  }
}

export async function clearAllOfflineMedia(): Promise<void> {
  saveIndex([]);
  if (isOfflineCacheSupported()) {
    try {
      await caches.delete(OFFLINE_MEDIA_CACHE);
    } catch {
      // ignore
    }
  }
}

/**
 * Save audio or video directly into the user's phone/device Downloads folder!
 * If already cached inside the app, exports directly from local cache with ZERO mobile data.
 */
export async function saveMediaToPhone(
  mediaUrl: string,
  title: string,
  kind: OfflineMediaKind
): Promise<void> {
  if (typeof window === "undefined") return;
  const filename = sanitizeFilename(title, mediaUrl, kind);

  // Fast path: if already saved inside the app, save straight from local cache (0 extra data & works offline!)
  const cachedBlobUrl = await getOfflineMediaBlobUrl(mediaUrl);
  if (cachedBlobUrl) {
    const a = document.createElement("a");
    a.href = cachedBlobUrl;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(cachedBlobUrl), 60_000);
    return;
  }

  // Network path: use `/api/media/download` so Content-Disposition: attachment saves straight to device Files!
  const href = buildPhoneDownloadUrl(mediaUrl, title, kind);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
