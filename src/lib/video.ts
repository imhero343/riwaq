/**
 * Utilities for parsing YouTube / direct video URLs and formatting timestamps
 * for the Riwaq unified teaching video system.
 */

export type VideoSourceType = "youtube" | "direct";

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Parse a YouTube timestamp parameter such as "90", "1m30s", "1h2m3s" into seconds.
 */
export function parseYouTubeTimeParam(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!match) return null;
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  const total = h * 3600 + m * 60 + s;
  return total > 0 ? total : null;
}

/**
 * Extract the 11-character YouTube video ID from any standard YouTube URL or raw ID.
 */
export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YT_ID_REGEX.test(trimmed)) return trimmed;

  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const u = new URL(withProto);
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();

    if (host === "youtu.be") {
      const seg = u.pathname.split("/").filter(Boolean)[0];
      return seg && YT_ID_REGEX.test(seg) ? seg : null;
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const v = u.searchParams.get("v");
      if (v && YT_ID_REGEX.test(v)) return v;

      const parts = u.pathname.split("/").filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === "embed" ||
          parts[0] === "shorts" ||
          parts[0] === "live" ||
          parts[0] === "v") &&
        YT_ID_REGEX.test(parts[1]!)
      ) {
        return parts[1]!;
      }
    }
  } catch {
    // Fallback regex for slightly malformed strings
    const m = trimmed.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([a-zA-Z0-9_-]{11})/);
    if (m?.[1]) return m[1];
  }
  return null;
}

/**
 * Detect whether a URL points to YouTube or a direct video stream (MP4/WebM/HLS).
 */
export function detectVideoSource(rawUrl: string): {
  sourceType: VideoSourceType;
  youtubeId: string | null;
  normalizedUrl: string;
  startHintSeconds: number | null;
} {
  const trimmed = rawUrl.trim();
  const youtubeId = extractYouTubeId(trimmed);
  let startHintSeconds: number | null = null;

  if (youtubeId) {
    try {
      const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const u = new URL(withProto);
      startHintSeconds =
        parseYouTubeTimeParam(u.searchParams.get("t")) ??
        parseYouTubeTimeParam(u.searchParams.get("start"));
    } catch {
      // ignore
    }
    return {
      sourceType: "youtube",
      youtubeId,
      normalizedUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
      startHintSeconds,
    };
  }

  return {
    sourceType: "direct",
    youtubeId: null,
    normalizedUrl: trimmed,
    startHintSeconds: null,
  };
}

/**
 * Parse a human timestamp ("hh:mm:ss", "mm:ss", or integer seconds "125") into integer seconds.
 * Returns null if empty or invalid.
 */
export function parseTimestampToSeconds(
  input: string | number | null | undefined
): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    return Number.isFinite(input) && input >= 0 ? Math.floor(input) : null;
  }
  const s = input.trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);

  const parts = s.split(":").map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) return null;
  if (parts.some((p) => !/^\d+$/.test(p))) return null;

  if (parts.length === 2) {
    const [m, sec] = parts.map(Number);
    if (sec! >= 60) return null;
    return m! * 60 + sec!;
  }
  const [h, m, sec] = parts.map(Number);
  if (m! >= 60 || sec! >= 60) return null;
  return h! * 3600 + m! * 60 + sec!;
}

/**
 * Format seconds as "mm:ss" or "h:mm:ss".
 */
export function formatSeconds(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds)) {
    return "00:00";
  }
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function getYouTubeThumbnail(youtubeId: string): string {
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

/**
 * Shared client view types for Teaching Videos & Teachers.
 */
export interface BookTeacherView {
  id: number;
  bookId: number;
  scholarId?: number | null;
  name: string;
  title: string | null;
  bio: string | null;
  playlistUrl: string | null;
  sortOrder: number;
}

export const ALLOWED_VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".webm",
  ".mov",
  ".m4v",
]);

export const ALLOWED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
  "application/octet-stream",
];

export function isAllowedVideoFilename(filename: string): boolean {
  const idx = filename.lastIndexOf(".");
  if (idx < 0) return false;
  return ALLOWED_VIDEO_EXTENSIONS.has(filename.slice(idx).toLowerCase());
}

export interface LessonVideoView {
  id: number;
  bookId: number;
  teacherId: number;
  chapterId: number | null;
  topicId: number | null;
  title: string;
  sourceType: VideoSourceType;
  videoUrl: string;
  youtubeId: string | null;
  downloadFilePath?: string | null;
  downloadFileSizeBytes?: number | null;
  startSeconds: number;
  endSeconds: number | null;
  durationSeconds: number | null;
  notes: string | null;
  sortOrder: number;
}
