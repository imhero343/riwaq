/**
 * Where uploaded files live: the Riwaq file server (books, covers) or Vercel Blob (older uploads).
 * Safe to import on the client.
 */

/** The file server (Caddy on the VPS). A free sslip.io name for now; swap in a real domain later. */
export const FILE_HOST_BASE = "https://files-191-45-6-64.sslip.io";

const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";

/** Our own hosted files (file server or Vercel Blob), as opposed to any other web address. */
export function isHostedFileUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    return u.hostname.endsWith(BLOB_HOST_SUFFIX) || u.origin === new URL(FILE_HOST_BASE).origin;
  } catch {
    return false;
  }
}

/** Public URL of a file on the file server, e.g. fileHostUrl("books/x-v1.pdf"). */
export function fileHostUrl(key: string): string {
  return `${FILE_HOST_BASE}/${key.split("/").map(encodeURIComponent).join("/")}`;
}
