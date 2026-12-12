/**
 * Shared types & helpers for the Riwaq Uploaded Audio Lectures system.
 */

export interface LessonAudioView {
  id: number;
  bookId: number;
  teacherId: number;
  chapterId: number | null;
  topicId: number | null;
  title: string;
  filePath: string;
  fileSizeBytes: number | null;
  mimeType: string | null;
  startSeconds: number;
  endSeconds: number | null;
  durationSeconds: number | null;
  notes: string | null;
  sortOrder: number;
}

export interface SiblingAudioSegmentItem {
  audioId: number;
  topicId: number | null;
  title: string;
  topicTitle?: string | null;
  startSeconds: number;
  endSeconds: number | null;
}

export const ALLOWED_AUDIO_EXTENSIONS = new Set([
  ".mp3",
  ".m4a",
  ".wav",
  ".ogg",
  ".oga",
  ".opus",
  ".aac",
  ".webm",
  ".flac",
  ".amr",
  ".3gp",
  ".mp4",
]);

export const ALLOWED_AUDIO_MIME_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/aac",
  "audio/ogg",
  "audio/opus",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
  "audio/flac",
  "audio/x-flac",
  "audio/amr",
  "audio/3gpp",
  "video/mp4",
  "application/octet-stream",
];

export function isAllowedAudioFilename(filename: string): boolean {
  const idx = filename.lastIndexOf(".");
  if (idx < 0) return false;
  return ALLOWED_AUDIO_EXTENSIONS.has(filename.slice(idx).toLowerCase());
}

export function formatAudioFileSize(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
