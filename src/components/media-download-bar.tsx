"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  CloudDownload,
  ExternalLink,
  FolderDown,
  Info,
  Loader2,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import {
  downloadMediaToApp,
  isMediaSavedInApp,
  isOfflineCacheSupported,
  OFFLINE_MEDIA_CHANGED_EVENT,
  removeOfflineMedia,
  saveMediaToPhone,
  type OfflineMediaKind,
} from "@/lib/offline-media";
import { formatAudioFileSize } from "@/lib/audio";

export function MediaDownloadBar({
  id,
  kind,
  itemId,
  mediaUrl,
  title,
  teacherName,
  teacherTitle,
  bookTitle,
  bookSlug,
  topicTitle,
  startSeconds = 0,
  endSeconds = null,
  durationSeconds = null,
  mimeType = null,
  fileSizeBytes = null,
  notes = null,
  youtubeFallbackUrl = null,
  compact = false,
}: {
  id: string;
  kind: OfflineMediaKind;
  itemId: number;
  mediaUrl: string | null;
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
  fileSizeBytes?: number | null;
  notes?: string | null;
  youtubeFallbackUrl?: string | null;
  compact?: boolean;
}) {
  const [savedInApp, setSavedInApp] = useState(false);
  const [downloadingInApp, setDownloadingInApp] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [savingToPhone, setSavingToPhone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cacheSupported, setCacheSupported] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setCacheSupported(isOfflineCacheSupported());
    const sync = () => {
      if (!mediaUrl) {
        setSavedInApp(false);
        return;
      }
      setSavedInApp(isMediaSavedInApp(id, mediaUrl));
    };
    sync();
    window.addEventListener(OFFLINE_MEDIA_CHANGED_EVENT, sync);
    return () => {
      window.removeEventListener(OFFLINE_MEDIA_CHANGED_EVENT, sync);
    };
  }, [id, mediaUrl]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function handleSaveInApp() {
    if (!mediaUrl || downloadingInApp) return;
    setErrorMsg(null);
    setDownloadingInApp(true);
    setProgressPct(2);
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      await downloadMediaToApp(
        {
          id,
          kind,
          itemId,
          mediaUrl,
          title,
          teacherName,
          teacherTitle,
          bookTitle,
          bookSlug,
          topicTitle,
          startSeconds,
          endSeconds,
          durationSeconds,
          mimeType,
          notes,
        },
        (pct) => setProgressPct(pct),
        ac.signal
      );
      setSavedInApp(true);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setErrorMsg(null);
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "تعذّر الحفظ داخل التطبيق"
        );
      }
    } finally {
      setDownloadingInApp(false);
      abortRef.current = null;
    }
  }

  function handleCancelDownload() {
    abortRef.current?.abort();
    setDownloadingInApp(false);
    setProgressPct(0);
  }

  async function handleRemoveFromApp() {
    await removeOfflineMedia(id);
    setSavedInApp(false);
  }

  async function handleSaveToPhone() {
    if (!mediaUrl || savingToPhone) return;
    setErrorMsg(null);
    setSavingToPhone(true);
    try {
      await saveMediaToPhone(mediaUrl, title, kind);
    } catch {
      setErrorMsg("تعذّر بدء التنزيل على الهاتف.");
    } finally {
      setTimeout(() => setSavingToPhone(false), 700);
    }
  }

  const sizeLabel = formatAudioFileSize(fileSizeBytes);

  // YouTube-only video (no direct MP4 uploaded/attached yet)
  if (!mediaUrl) {
    if (!youtubeFallbackUrl) return null;
    return (
      <div
        dir="rtl"
        className="riwaq-pill-soft rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs border border-[var(--border-soft)]"
      >
        <div className="flex items-center gap-2 text-[var(--text-muted)] min-w-0">
          <Info className="w-4 h-4 text-[var(--gold)] shrink-0" />
          <span className="leading-relaxed">
            هذا الدرس مرتبط بيوتيوب (لا يسمح يوتيوب بالتنزيل المباشر من المتصفح) — للتحميل داخل التطبيق والهاتف يمكن رفع ملف MP4 من لوحة التحكم.
          </span>
        </div>
        <a
          href={youtubeFallbackUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3 py-1.5 rounded-xl text-[11px] font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1.5 shrink-0 transition"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>فتح في يوتيوب</span>
        </a>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className={`riwaq-pill-soft rounded-2xl border border-[var(--border-soft)] ${
        compact ? "p-2.5" : "p-3"
      } space-y-2.5`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
          <FolderDown className="w-3.5 h-3.5 text-[var(--gold)] shrink-0" />
          <span>
            خيارات التنزيل ({kind === "video" ? "فيديو" : "صوت"})
            {sizeLabel ? ` • ${sizeLabel}` : ""}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          {/* 1. In-App Offline Download Button / Progress / Saved State */}
          {cacheSupported && (
            <>
              {downloadingInApp ? (
                <div className="col-span-2 sm:col-span-1 inline-flex items-center justify-between sm:justify-center gap-2 px-3 h-10 rounded-xl bg-[var(--gold-soft)] border border-[var(--gold)]/40 text-xs font-bold text-[var(--gold-dark)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري الحفظ... {progressPct}%</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelDownload}
                    className="p-1 rounded-full hover:bg-black/10 cursor-pointer"
                    title="إلغاء التنزيل"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : savedInApp ? (
                <div className="flex items-center gap-1 min-w-0">
                  <Link
                    href="/downloads"
                    className="flex-1 sm:flex-none justify-center px-2.5 sm:px-3 h-10 rounded-xl text-xs font-semibold bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 hover:bg-emerald-500/20 transition truncate"
                    title="عرض كل الدروس المحفوظة بدون إنترنت"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">محفوظ بالتطبيق</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleRemoveFromApp}
                    className="w-10 h-10 shrink-0 rounded-xl riwaq-pill hover:border-rose-400 text-rose-500 inline-flex items-center justify-center cursor-pointer transition"
                    title="حذف من تنزيلات التطبيق"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveInApp}
                  className="px-2.5 sm:px-3.5 h-10 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 active:scale-95 transition shadow-xs"
                  style={{ backgroundColor: "var(--navy)" }}
                >
                  <CloudDownload className="w-4 h-4 text-[#E3C582] shrink-0" />
                  <span className="truncate">داخل التطبيق</span>
                </button>
              )}
            </>
          )}

          {/* 2. Save Directly to Phone / Device Storage */}
          <button
            type="button"
            disabled={savingToPhone}
            onClick={handleSaveToPhone}
            className="px-2.5 sm:px-3.5 h-10 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 active:scale-95 transition shadow-xs disabled:opacity-60"
            style={{ backgroundColor: "var(--gold)" }}
          >
            {savingToPhone ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Smartphone className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">
              {savingToPhone ? "جاري التحضير..." : "داخل الهاتف"}
            </span>
          </button>
        </div>
      </div>

      {/* Live Progress Track while saving in-app */}
      {downloadingInApp && (
        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{
              width: `${progressPct}%`,
              background: "linear-gradient(90deg, #B89146 0%, #E8CC8C 100%)",
            }}
          />
        </div>
      )}

      {errorMsg && (
        <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
