"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  CloudDownload,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Maximize2,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import {
  formatBytesLocalized,
  getSupplementLabelLocalized,
  type Locale,
} from "@/lib/i18n";
import { getDownloadHref, getFileUrl } from "@/lib/files";
import {
  StudyModePanel,
  type StudyChapterView,
} from "@/components/study-mode-panel";
import type { StudyQuizQuestion } from "@/components/quiz-runner";
import { useI18n } from "./i18n-provider";

interface VolumeItem {
  id: number;
  volumeNumber: number;
  title: string;
  pdfPath: string | null;
  pdfSizeBytes: number | null;
  pageCount: number | null;
  telegramUrl: string | null;
}

interface SupplementItem {
  id: number;
  title: string;
  type: string;
  description: string | null;
  filePath: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  telegramUrl: string | null;
}

export function BookStudyWorkspace({
  bookId,
  bookTitle,
  bookTelegramUrl,
  studyOverview,
  volumes,
  supplements,
  studyChapters,
  bookExamQuestions,
  studyLanguage = "ar",
}: {
  bookId: number;
  bookTitle: string;
  bookTelegramUrl: string | null;
  studyOverview: string | null;
  volumes: VolumeItem[];
  supplements: SupplementItem[];
  studyChapters: StudyChapterView[];
  bookExamQuestions: StudyQuizQuestion[];
  studyLanguage?: Locale;
}) {
  const { locale, t } = useI18n();
  const sortedVolumes = [...volumes].sort(
    (a, b) => a.volumeNumber - b.volumeNumber
  );
  const firstWithPdf = sortedVolumes.findIndex((v) => Boolean(v.pdfPath));
  const hasStudyContent = studyChapters.length > 0;

  const [activeTab, setActiveTab] = useState<"study" | "pdf" | "supplements">(
    hasStudyContent ? "study" : "pdf"
  );
  const [selectedVolIdx, setSelectedVolIdx] = useState(
    firstWithPdf >= 0 ? firstWithPdf : 0
  );
  const [pdfPageAnchor, setPdfPageAnchor] = useState<number | null>(null);
  const [showMobileInlinePdf, setShowMobileInlinePdf] = useState(false);
  const [previewSupplement, setPreviewSupplement] =
    useState<SupplementItem | null>(null);
  const [offlineSaved, setOfflineSaved] = useState(false);
  const [savingOffline, setSavingOffline] = useState(false);

  const activeVolume = sortedVolumes[selectedVolIdx] ?? null;
  const activePdfUrl = getFileUrl(activeVolume?.pdfPath);
  const activeTelegram = activeVolume?.telegramUrl || bookTelegramUrl;

  useEffect(() => {
    if (typeof window === "undefined" || !("caches" in window)) return;
    caches
      .open("riwaq-offline-books-v1")
      .then((cache) => cache.match(window.location.pathname))
      .then((hit) => setOfflineSaved(Boolean(hit)))
      .catch(() => {});
  }, []);

  async function toggleSaveOffline() {
    if (typeof window === "undefined" || !("caches" in window)) return;
    setSavingOffline(true);
    try {
      const cache = await caches.open("riwaq-offline-books-v1");
      const pagePath = window.location.pathname;
      const pdfUrls = sortedVolumes
        .map((v) => getFileUrl(v.pdfPath))
        .filter((u): u is string => typeof u === "string" && u.startsWith("/"));

      if (offlineSaved) {
        await cache.delete(pagePath);
        for (const u of pdfUrls) await cache.delete(u);
        setOfflineSaved(false);
      } else {
        await cache.add(pagePath);
        for (const u of pdfUrls) {
          try {
            await cache.add(u);
          } catch {
            // Skip external or unavailable PDFs cleanly
          }
        }
        setOfflineSaved(true);
      }
    } finally {
      setSavingOffline(false);
    }
  }

  function handleJumpToPdfPage(page: number, volumeNumber?: number | null) {
    if (volumeNumber) {
      const idx = sortedVolumes.findIndex((v) => v.volumeNumber === volumeNumber);
      if (idx >= 0) setSelectedVolIdx(idx);
    }
    setPdfPageAnchor(page);
    setActiveTab("pdf");
  }

  const totalTopicsCount = studyChapters.reduce(
    (sum, c) => sum + c.topics.length,
    0
  );

  const activePdfHref = activePdfUrl
    ? pdfPageAnchor
      ? `${activePdfUrl}#page=${pdfPageAnchor}`
      : activePdfUrl
    : null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Main Tabs Bar — Mobile-friendly wrap & scroll */}
      <div className="riwaq-card p-2.5 sm:p-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("study")}
          className={`px-4 sm:px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition cursor-pointer inline-flex items-center gap-1.5 sm:gap-2 ${
            activeTab === "study"
              ? "bg-[var(--gold)] text-white shadow-xs"
              : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
          }`}
        >
          <GraduationCap className="w-4 h-4 shrink-0" />
          <span>{t.book.tabStudy}</span>
          {totalTopicsCount > 0 && (
            <span className="text-xs opacity-85">({totalTopicsCount})</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("pdf")}
          className={`px-4 sm:px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition cursor-pointer inline-flex items-center gap-1.5 sm:gap-2 ${
            activeTab === "pdf"
              ? "bg-[var(--gold)] text-white shadow-xs"
              : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>{t.book.tabPdf}</span>
          <span className="text-xs opacity-85">({sortedVolumes.length})</span>
        </button>

        {supplements.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab("supplements")}
            className={`px-4 sm:px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold transition cursor-pointer inline-flex items-center gap-1.5 sm:gap-2 ${
              activeTab === "supplements"
                ? "bg-[var(--gold)] text-white shadow-xs"
                : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{t.book.tabSupplements}</span>
            <span className="text-xs opacity-85">({supplements.length})</span>
          </button>
        )}

        <button
          type="button"
          disabled={savingOffline}
          onClick={toggleSaveOffline}
          title={t.book.saveOfflineTitle}
          className={`ms-auto px-3.5 sm:px-4 py-2.5 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60 ${
            offlineSaved
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
              : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
          }`}
        >
          {offlineSaved ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <CloudDownload className="w-4 h-4 text-[var(--gold)]" />
          )}
          <span>
            {savingOffline
              ? t.book.savingOffline
              : offlineSaved
              ? t.book.savedOffline
              : t.book.saveOffline}
          </span>
        </button>
      </div>

      {/* Tab 1: Interactive Study Mode */}
      {activeTab === "study" && (
        <StudyModePanel
          bookId={bookId}
          bookTitle={bookTitle}
          studyOverview={studyOverview}
          chapters={studyChapters}
          bookExamQuestions={bookExamQuestions}
          studyLanguage={studyLanguage}
          onJumpToPdfPage={handleJumpToPdfPage}
        />
      )}

      {/* Tab 2: PDF Volumes & Smart Mobile/Desktop Reader */}
      {activeTab === "pdf" && (
        <div className="riwaq-card p-4 sm:p-6 space-y-5">
          {sortedVolumes.length > 1 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                {t.book.volumesHeading}
              </div>
              <div className="flex flex-wrap gap-2">
                {sortedVolumes.map((vol, idx) => {
                  const selected = idx === selectedVolIdx;
                  return (
                    <button
                      key={vol.id}
                      type="button"
                      onClick={() => {
                        setSelectedVolIdx(idx);
                        setPdfPageAnchor(null);
                      }}
                      className={`px-4 py-2 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 ${
                        selected
                          ? "bg-[var(--navy)] text-white"
                          : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor: vol.pdfPath
                            ? "var(--gold)"
                            : "#9A9AA3",
                        }}
                      />
                      <span>{vol.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeVolume ? (
            <div className="space-y-4">
              {/* Volume Info & Actions Bar (Desktop & Tablet) */}
              <div className="riwaq-pill rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-base text-[var(--text-main)]">
                    {activeVolume.title}
                    {pdfPageAnchor
                      ? ` — ${t.common.pageAbbr} ${pdfPageAnchor}`
                      : ""}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-1 flex flex-wrap items-center gap-3">
                    {activeVolume.pageCount && (
                      <span>
                        {activeVolume.pageCount} {t.common.pagesWord}
                      </span>
                    )}
                    {activeVolume.pdfSizeBytes && (
                      <span>
                        {t.common.sizeLabel}:{" "}
                        {formatBytesLocalized(activeVolume.pdfSizeBytes, locale)}
                      </span>
                    )}
                    <span>
                      {activePdfUrl ? t.book.pdfAvailable : t.book.pdfMissing}
                    </span>
                  </div>
                </div>

                <div className="hidden md:flex flex-wrap items-center gap-2">
                  {activePdfUrl && activePdfHref && (
                    <>
                      <a
                        href={getDownloadHref(
                          activePdfUrl,
                          `${bookTitle} - ${activeVolume.title}.pdf`
                        )}
                        download={`${bookTitle} - ${activeVolume.title}.pdf`}
                        className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-95 transition"
                        style={{ backgroundColor: "var(--gold)" }}
                      >
                        <Download className="w-4 h-4" />
                        <span>{t.book.directDownload}</span>
                      </a>
                      <a
                        href={activePdfHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2.5 rounded-2xl text-xs font-semibold riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)] transition inline-flex items-center gap-1.5"
                      >
                        <Maximize2 className="w-4 h-4 text-[var(--gold)]" />
                        <span>{t.book.openFullscreen}</span>
                      </a>
                    </>
                  )}
                  {activeTelegram && (
                    <a
                      href={activeTelegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-95 transition"
                      style={{ backgroundColor: "var(--navy)" }}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t.common.viaTelegram}</span>
                    </a>
                  )}
                </div>
              </div>

              {activePdfUrl && activePdfHref ? (
                <>
                  {/* Mobile Native PDF Launch Card (< md) — avoids iOS Safari frozen-page-1 iframe bug */}
                  <div className="md:hidden riwaq-pill rounded-3xl p-5 text-center space-y-4">
                    <div
                      className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
                      style={{ backgroundColor: "var(--gold-soft)" }}
                    >
                      <BookOpen className="w-7 h-7 text-[var(--gold)]" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="font-bold text-base text-[var(--text-main)]">
                        {t.book.mobilePdfTitle}
                        {pdfPageAnchor
                          ? ` (${t.common.pageAbbr} ${pdfPageAnchor})`
                          : ""}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        {t.book.mobilePdfDesc}
                      </p>
                    </div>
                    <div className="space-y-2.5">
                      <a
                        href={activePdfHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 rounded-2xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition shadow-xs"
                        style={{ backgroundColor: "var(--gold)" }}
                      >
                        <Maximize2 className="w-4 h-4" />
                        <span>{t.book.openPdfNow}</span>
                      </a>

                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={getDownloadHref(
                            activePdfUrl,
                            `${bookTitle} - ${activeVolume.title}.pdf`
                          )}
                          download={`${bookTitle} - ${activeVolume.title}.pdf`}
                          className={`py-2.5 rounded-2xl text-xs font-semibold riwaq-pill-soft text-[var(--text-main)] inline-flex items-center justify-center gap-1.5 ${
                            !activeTelegram ? "col-span-2" : ""
                          }`}
                        >
                          <Download className="w-4 h-4 text-[var(--gold)]" />
                          <span>{t.book.directDownload}</span>
                        </a>
                        {activeTelegram && (
                          <a
                            href={activeTelegram}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                            style={{ backgroundColor: "var(--navy)" }}
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{t.common.viaTelegram}</span>
                          </a>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowMobileInlinePdf((v) => !v)}
                        className="text-xs font-medium text-[var(--gold-dark)] underline pt-1 cursor-pointer"
                      >
                        {showMobileInlinePdf
                          ? t.book.hideInlinePreview
                          : t.book.showInlinePreview}
                      </button>
                    </div>
                  </div>

                  {/* Desktop Inline PDF Reader (always visible on md+, optional on mobile) */}
                  <div
                    className={`${
                      showMobileInlinePdf ? "block" : "hidden md:block"
                    } rounded-3xl overflow-hidden border border-[var(--border-soft)] bg-black/5`}
                  >
                    <iframe
                      key={`${activeVolume.id}-${pdfPageAnchor ?? 0}`}
                      src={
                        pdfPageAnchor
                          ? `${activePdfUrl}#page=${pdfPageAnchor}&view=FitH`
                          : `${activePdfUrl}#view=FitH`
                      }
                      title={`${bookTitle} - ${activeVolume.title}`}
                      className="w-full h-[72vh] min-h-[520px] bg-white"
                    />
                  </div>
                </>
              ) : (
                <div className="rounded-3xl border border-dashed border-[var(--border-soft)] p-10 text-center space-y-2">
                  <FileText className="w-10 h-10 mx-auto text-[var(--gold)] opacity-70" />
                  <div className="font-bold text-sm text-[var(--text-main)]">
                    {t.book.noPdfTitle}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                    {t.book.noPdfDesc}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              {t.book.noVolumes}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Supplements */}
      {activeTab === "supplements" && (
        <div className="riwaq-card p-5 sm:p-6 space-y-4">
          {supplements.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[var(--border-soft)] p-10 text-center space-y-2">
              <Sparkles className="w-10 h-10 mx-auto text-[var(--gold)] opacity-70" />
              <div className="font-bold text-sm text-[var(--text-main)]">
                {t.book.noSupplementsTitle}
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {t.book.noSupplementsDesc}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {supplements.map((sup) => {
                const fileUrl = getFileUrl(sup.filePath);
                const isImage =
                  sup.mimeType?.startsWith("image/") ||
                  Boolean(sup.filePath?.match(/\.(svg|png|jpe?g|webp)$/i));
                const isPdf =
                  sup.mimeType === "application/pdf" ||
                  Boolean(sup.filePath?.endsWith(".pdf"));

                return (
                  <div
                    key={sup.id}
                    className="riwaq-pill rounded-3xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="px-3 py-1 rounded-full text-xs font-medium text-white"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          {getSupplementLabelLocalized(sup.type, locale)}
                        </span>
                        {sup.fileSizeBytes && (
                          <span className="text-xs text-[var(--text-muted)]">
                            {formatBytesLocalized(sup.fileSizeBytes, locale)}
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-bold text-base text-[var(--text-main)]">
                          {sup.title}
                        </h3>
                        {sup.description && (
                          <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                            {sup.description}
                          </p>
                        )}
                      </div>

                      {fileUrl && isImage && (
                        <button
                          type="button"
                          onClick={() => setPreviewSupplement(sup)}
                          className="block w-full rounded-2xl overflow-hidden border border-[var(--border-soft)] bg-white cursor-pointer hover:opacity-95 transition"
                        >
                          <img
                            src={fileUrl}
                            alt={sup.title}
                            className="w-full max-h-56 object-contain p-2"
                          />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-soft)]">
                      {fileUrl && (isImage || isPdf) && (
                        <button
                          type="button"
                          onClick={() => setPreviewSupplement(sup)}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer inline-flex items-center gap-1.5"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>{t.common.preview}</span>
                        </button>
                      )}
                      {fileUrl && (
                        <a
                          href={getDownloadHref(fileUrl, sup.title)}
                          download
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold riwaq-pill-soft text-[var(--text-main)] inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[var(--gold)]" />
                          <span>{t.common.download}</span>
                        </a>
                      )}
                      {sup.telegramUrl && (
                        <a
                          href={sup.telegramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                          style={{ backgroundColor: "var(--navy)" }}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{t.common.telegram}</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal for Supplement Preview */}
      {previewSupplement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="relative w-full max-w-4xl max-h-[90vh] riwaq-card overflow-hidden flex flex-col">
            <div className="p-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-3">
              <div className="font-bold text-sm text-[var(--text-main)]">
                {previewSupplement.title}
              </div>
              <button
                type="button"
                onClick={() => setPreviewSupplement(null)}
                aria-label={t.common.close}
                className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-white">
              {previewSupplement.filePath?.endsWith(".pdf") ? (
                <iframe
                  src={getFileUrl(previewSupplement.filePath) ?? ""}
                  title={previewSupplement.title}
                  className="w-full h-[70vh]"
                />
              ) : (
                <img
                  src={getFileUrl(previewSupplement.filePath) ?? ""}
                  alt={previewSupplement.title}
                  className="w-full h-auto max-h-[75vh] object-contain mx-auto"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
