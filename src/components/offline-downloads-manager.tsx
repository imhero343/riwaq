"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  FolderDown,
  HardDrive,
  Headphones,
  Play,
  Smartphone,
  Trash2,
  Video,
  WifiOff,
} from "lucide-react";
import { formatAudioFileSize } from "@/lib/audio";
import { formatSeconds } from "@/lib/video";
import {
  clearAllOfflineMedia,
  getTotalOfflineMediaBytes,
  listOfflineMedia,
  OFFLINE_MEDIA_CHANGED_EVENT,
  removeOfflineMedia,
  saveMediaToPhone,
  type OfflineMediaRecord,
} from "@/lib/offline-media";
import { RiwaqAudioPlayer } from "./riwaq-audio-player";
import { RiwaqVideoPlayer } from "./riwaq-video-player";

export function OfflineDownloadsManager() {
  const [records, setRecords] = useState<OfflineMediaRecord[]>([]);
  const [totalBytes, setTotalBytes] = useState(0);
  const [filter, setFilter] = useState<"all" | "audio" | "video">("all");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const refresh = () => {
      const list = listOfflineMedia();
      setRecords(list);
      setTotalBytes(getTotalOfflineMediaBytes());
      setLoaded(true);
    };
    refresh();
    window.addEventListener(OFFLINE_MEDIA_CHANGED_EVENT, refresh);
    return () => {
      window.removeEventListener(OFFLINE_MEDIA_CHANGED_EVENT, refresh);
    };
  }, []);

  const filtered = useMemo(() => {
    if (filter === "all") return records;
    return records.filter((r) => r.kind === filter);
  }, [records, filter]);

  const activeRecord = useMemo(() => {
    if (!activeId) return null;
    return records.find((r) => r.id === activeId) ?? null;
  }, [records, activeId]);

  const audioCount = records.filter((r) => r.kind === "audio").length;
  const videoCount = records.filter((r) => r.kind === "video").length;

  async function handleRemove(r: OfflineMediaRecord) {
    if (!window.confirm(`هل تريد حذف «${r.title}» من تنزيلات التطبيق؟`)) return;
    await removeOfflineMedia(r.id);
    if (activeId === r.id) setActiveId(null);
  }

  async function handleClearAll() {
    if (
      !window.confirm(
        `هل تريد حذف جميع الدروس المحفوظة داخل التطبيق (${records.length} درس) لتفريغ المساحة؟`
      )
    ) {
      return;
    }
    await clearAllOfflineMedia();
    setActiveId(null);
  }

  return (
    <div className="space-y-5">
      {/* Hero Summary Card */}
      <section className="riwaq-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[var(--gold-soft)] text-[var(--gold-dark)]">
              <WifiOff className="w-3.5 h-3.5" />
              <span>يعمل بدون إنترنت داخل التطبيق</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-main)] flex items-center gap-2 pt-1">
              <FolderDown className="w-6 h-6 text-[var(--gold)]" />
              <span>تنزيلاتي داخل التطبيق</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              جميع الدروس الصوتية والمرئية التي حفظتها داخل تطبيق رِواق للاستماع والمشاهدة في أي وقت بدون إنترنت، مع إمكانية نقلها لملفات الهاتف بضغطة واحدة.
            </p>
          </div>

          {records.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold riwaq-pill hover:border-rose-400 text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>تفريغ التنزيلات</span>
            </button>
          )}
        </div>

        {/* Storage & Counts Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-xl riwaq-pill-soft text-[var(--text-main)] font-semibold inline-flex items-center gap-1.5">
            <Headphones className="w-3.5 h-3.5 text-[var(--gold)]" />
            <span>{audioCount} درس صوتي</span>
          </span>
          <span className="px-3 py-1.5 rounded-xl riwaq-pill-soft text-[var(--text-main)] font-semibold inline-flex items-center gap-1.5">
            <Video className="w-3.5 h-3.5 text-[var(--gold)]" />
            <span>{videoCount} درس مرئي</span>
          </span>
          <span className="px-3 py-1.5 rounded-xl riwaq-pill-soft text-[var(--gold-dark)] font-semibold inline-flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5" />
            <span>
              المساحة المستخدمة:{" "}
              <span dir="ltr" className="font-mono">
                {totalBytes > 0 ? formatAudioFileSize(totalBytes) : "0 MB"}
              </span>
            </span>
          </span>
        </div>
      </section>

      {/* Active Offline Player */}
      {activeRecord && (
        <section className="riwaq-card p-4 sm:p-6 space-y-3 border border-[var(--gold)]/45">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--gold-dark)]">
                جاري التشغيل من تنزيلات التطبيق (بدون إنترنت)
              </div>
              <div className="text-sm sm:text-base font-bold text-[var(--text-main)] truncate">
                {activeRecord.title}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeRecord.bookSlug && (
                <Link
                  href={`/books/${activeRecord.bookSlug}`}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>صفحة الكتاب</span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => setActiveId(null)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold riwaq-pill-soft text-[var(--text-muted)] cursor-pointer"
              >
                إغلاق المشغّل
              </button>
            </div>
          </div>

          {activeRecord.kind === "audio" ? (
            <RiwaqAudioPlayer
              audio={{
                id: activeRecord.itemId,
                bookId: 0,
                teacherId: 0,
                chapterId: null,
                topicId: null,
                title: activeRecord.title,
                filePath: activeRecord.mediaUrl,
                fileSizeBytes: activeRecord.sizeBytes,
                mimeType: activeRecord.mimeType,
                startSeconds: activeRecord.startSeconds,
                endSeconds: activeRecord.endSeconds,
                durationSeconds: activeRecord.durationSeconds,
                notes: activeRecord.notes ?? null,
                sortOrder: 0,
              }}
              teacherName={activeRecord.teacherName ?? undefined}
              teacherTitle={activeRecord.teacherTitle}
              bookTitle={activeRecord.bookTitle}
              bookSlug={activeRecord.bookSlug}
              topicTitle={activeRecord.topicTitle}
            />
          ) : (
            <RiwaqVideoPlayer
              video={{
                id: activeRecord.itemId,
                bookId: 0,
                teacherId: 0,
                chapterId: null,
                topicId: null,
                title: activeRecord.title,
                sourceType: "direct",
                videoUrl: activeRecord.mediaUrl,
                youtubeId: null,
                downloadFilePath: activeRecord.mediaUrl,
                downloadFileSizeBytes: activeRecord.sizeBytes,
                startSeconds: activeRecord.startSeconds,
                endSeconds: activeRecord.endSeconds,
                durationSeconds: activeRecord.durationSeconds,
                notes: activeRecord.notes ?? null,
                sortOrder: 0,
              }}
              teacherName={activeRecord.teacherName ?? undefined}
              teacherTitle={activeRecord.teacherTitle}
              bookTitle={activeRecord.bookTitle}
              bookSlug={activeRecord.bookSlug}
              topicTitle={activeRecord.topicTitle}
            />
          )}
        </section>
      )}

      {/* Filter Bar & Saved Lessons List */}
      <section className="riwaq-card p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "all", label: `الكل (${records.length})` },
              { key: "audio", label: `الدروس الصوتية (${audioCount})` },
              { key: "video", label: `الدروس المرئية (${videoCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                filter === tab.key
                  ? "bg-[var(--navy)] text-white"
                  : "riwaq-pill-soft text-[var(--text-muted)] hover:border-[var(--gold)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {!loaded ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            جاري فحص الذاكرة المحلية للتطبيق...
          </div>
        ) : filtered.length === 0 ? (
          <div className="riwaq-pill-soft rounded-2xl p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--gold-soft)] flex items-center justify-center mx-auto">
              <FolderDown className="w-6 h-6 text-[var(--gold-dark)]" />
            </div>
            <div className="text-sm font-bold text-[var(--text-main)]">
              لا توجد دروس محفوظة داخل التطبيق بعد
            </div>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
              افتح أي درس صوتي أو مرئي واضغط على زر **«تنزيل داخل التطبيق»** ليُحفظ هنا وتتمكّن من تشغيله في أي وقت بدون إنترنت.
            </p>
            <Link
              href="/sciences"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white"
              style={{ backgroundColor: "var(--gold)" }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>تصفّح الكتب والدروس</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((r) => {
              const isCurrent = activeId === r.id;
              return (
                <div
                  key={r.id}
                  className={`rounded-2xl p-3.5 border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isCurrent
                      ? "bg-[var(--gold-soft)]/50 border-[var(--gold)]"
                      : "riwaq-pill-soft border-[var(--border-soft)]"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveId(r.id)}
                      className="w-11 h-11 rounded-xl bg-[var(--navy)] flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90"
                      title="تشغيل بدون إنترنت"
                    >
                      {r.kind === "audio" ? (
                        <Headphones className="w-5 h-5 text-[#E3C582]" />
                      ) : (
                        <Video className="w-5 h-5 text-[#E3C582]" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-bold text-[var(--text-main)] truncate">
                        {r.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold">
                          {r.kind === "audio" ? "صوتي" : "فيديو"}
                        </span>
                        {r.teacherName && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--navy)] text-white font-semibold">
                            {r.teacherName}
                          </span>
                        )}
                        {r.bookTitle && (
                          <span className="text-[var(--text-muted)] truncate">
                            الكتاب: {r.bookTitle}
                          </span>
                        )}
                        {r.sizeBytes > 0 && (
                          <span
                            dir="ltr"
                            className="font-mono text-[var(--text-muted)]"
                          >
                            • {formatAudioFileSize(r.sizeBytes)}
                          </span>
                        )}
                        {(r.startSeconds > 0 || r.endSeconds !== null) && (
                          <span
                            dir="ltr"
                            className="font-mono text-[var(--text-muted)] inline-flex items-center gap-0.5"
                          >
                            <Clock className="w-3 h-3" />
                            {formatSeconds(r.startSeconds)}
                            {r.endSeconds !== null
                              ? `–${formatSeconds(r.endSeconds)}`
                              : "→"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveId(r.id)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                      style={{ backgroundColor: "var(--gold)" }}
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>تشغيل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        saveMediaToPhone(r.mediaUrl, r.title, r.kind)
                      }
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--text-main)] inline-flex items-center gap-1 cursor-pointer"
                      title="حفظ نسخة داخل ملفات الهاتف بدون استهلاك إنترنت إضافي"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[var(--gold)]" />
                      <span>للهاتف</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemove(r)}
                      className="p-1.5 rounded-xl riwaq-pill hover:border-rose-400 text-rose-500 cursor-pointer"
                      title="حذف من تنزيلات التطبيق"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
