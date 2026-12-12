"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { upload as uploadToVercelBlob } from "@vercel/blob/client";
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileAudio,
  Headphones,
  Layers,
  Loader2,
  Play,
  Plus,
  Save,
  Scissors,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { normalizeArabic } from "@/lib/arabic";
import { getDownloadHref, getFileUrl } from "@/lib/files";
import {
  formatSeconds,
  parseTimestampToSeconds,
  type BookTeacherView,
} from "@/lib/video";
import {
  formatAudioFileSize,
  isAllowedAudioFilename,
  type LessonAudioView,
} from "@/lib/audio";
import { RiwaqAudioPlayer } from "@/components/riwaq-audio-player";
import type {
  AdminChapterOption,
  AdminScholarOption,
  AdminTopicOption,
} from "@/components/admin/book-videos-manager";

interface AudioSplitRowDraft {
  key: string;
  targetValue: string; // "" | "topic:123" | "chapter:45"
  title: string;
  startText: string;
  endText: string;
  notes: string;
}

interface UploadedAudioMeta {
  filePath: string;
  fileName: string;
  fileSizeBytes: number | null;
  mimeType: string | null;
  storageProvider: "local" | "vercel-blob";
  durationSeconds: number | null;
}

function makeEmptyAudioRow(prevEnd = "00:00"): AudioSplitRowDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    targetValue: "",
    title: "",
    startText: prevEnd,
    endText: "",
    notes: "",
  };
}

function detectLocalAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const el = document.createElement("audio");
      el.preload = "metadata";
      const cleanup = () => {
        URL.revokeObjectURL(url);
      };
      el.onloadedmetadata = () => {
        const dur = Number.isFinite(el.duration) && el.duration > 0
          ? Math.round(el.duration)
          : null;
        cleanup();
        resolve(dur);
      };
      el.onerror = () => {
        cleanup();
        resolve(null);
      };
      el.src = url;
    } catch {
      resolve(null);
    }
  });
}

function uploadViaLocalApi(
  file: File,
  onProgress: (pct: number) => void
): Promise<{
  relativePath: string;
  sizeBytes: number;
  mimeType: string;
  storageProvider: "local" | "vercel-blob";
}> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve(json);
        } else {
          reject(new Error(json.error || `فشل رفع الصوت (${xhr.status})`));
        }
      } catch {
        reject(new Error("استجابة غير صالحة من السيرفر أثناء رفع الصوت"));
      }
    };
    xhr.onerror = () => reject(new Error("تعذّر الاتصال بالسيرفر أثناء رفع الصوت"));
    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", "audio");
    xhr.send(fd);
  });
}

export function BookAudiosManager({
  bookId,
  bookTitle,
  chapters,
  topics,
  scholarsDirectory = [],
  teachers,
  onTeacherLinked,
  initialAudios,
}: {
  bookId: number;
  bookTitle: string;
  chapters: AdminChapterOption[];
  topics: AdminTopicOption[];
  scholarsDirectory?: AdminScholarOption[];
  teachers: BookTeacherView[];
  onTeacherLinked?: (teacher: BookTeacherView) => void;
  initialAudios: LessonAudioView[];
}) {
  const [audios, setAudios] = useState<LessonAudioView[]>(initialAudios);

  // Selected Teacher ("teacher:<id>" | "scholar:<id>" | "")
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    teachers[0] ? `teacher:${teachers[0].id}` : ""
  );

  // Direct Audio File Upload State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [directBlobEnabled, setDirectBlobEnabled] = useState<boolean | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedAudio, setUploadedAudio] = useState<UploadedAudioMeta | null>(
    null
  );

  // Single vs Multi-Topic Split State
  const [addMode, setAddMode] = useState<"single" | "split">("single");
  const [rows, setRows] = useState<AudioSplitRowDraft[]>([
    makeEmptyAudioRow("00:00"),
  ]);
  const [savingAudios, setSavingAudios] = useState(false);

  // List Filter, Live Preview & Inline Edit
  const [filterTeacherId, setFilterTeacherId] = useState<string>("all");
  const [previewAudio, setPreviewAudio] = useState<LessonAudioView | null>(null);
  const [editingAudioId, setEditingAudioId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editStart, setEditStart] = useState("00:00");
  const [editEnd, setEditEnd] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Check if direct Vercel Blob upload is available on this server
  useEffect(() => {
    fetch("/api/admin/upload/blob-token")
      .then((r) => (r.ok ? r.json() : { directBlobEnabled: false }))
      .then((j) => setDirectBlobEnabled(Boolean(j.directBlobEnabled)))
      .catch(() => setDirectBlobEnabled(false));
  }, []);

  // Keep selectedTeacherId valid if teachers list updates from Video tab
  useEffect(() => {
    if (!selectedTeacherId && teachers[0]) {
      setSelectedTeacherId(`teacher:${teachers[0].id}`);
    }
  }, [teachers, selectedTeacherId]);

  const teacherMap = useMemo(
    () => new Map(teachers.map((t) => [t.id, t])),
    [teachers]
  );
  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );
  const topicMap = useMemo(
    () => new Map(topics.map((tp) => [tp.id, tp])),
    [topics]
  );

  const availableDirectoryGroups = useMemo(() => {
    const linkedScholarIds = new Set(
      teachers.map((t) => t.scholarId).filter((id): id is number => Boolean(id))
    );
    const linkedNormNames = new Set(teachers.map((t) => normalizeArabic(t.name)));
    const unlinked = scholarsDirectory.filter(
      (sc) =>
        !linkedScholarIds.has(sc.id) &&
        !linkedNormNames.has(normalizeArabic(sc.name))
    );
    return {
      teachersOnly: unlinked
        .filter((s) => s.role === "teacher")
        .sort((a, b) => b.id - a.id),
      bothRole: unlinked.filter((s) => s.role === "both"),
      authorsOnly: unlinked.filter((s) => s.role === "author"),
    };
  }, [scholarsDirectory, teachers]);

  const topicsByChapter = useMemo(() => {
    return chapters.map((ch) => ({
      chapter: ch,
      topics: topics.filter((tp) => tp.chapterId === ch.id),
    }));
  }, [chapters, topics]);

  // Existing uploaded audio files in this book (allow reusing to add more topic splits!)
  const existingUploadedFiles = useMemo(() => {
    const seen = new Map<string, LessonAudioView>();
    for (const a of audios) {
      if (!seen.has(a.filePath)) seen.set(a.filePath, a);
    }
    return [...seen.values()];
  }, [audios]);

  const filteredAudios = useMemo(() => {
    if (filterTeacherId === "all") return audios;
    const tid = Number(filterTeacherId);
    return audios.filter((a) => a.teacherId === tid);
  }, [audios, filterTeacherId]);

  function showNotice(msg: string) {
    setErrorMsg(null);
    setStatusMsg(msg);
  }

  function showError(msg: string) {
    setStatusMsg(null);
    setErrorMsg(msg);
  }

  function parseTarget(val: string): {
    topicId: number | null;
    chapterId: number | null;
  } {
    if (val.startsWith("topic:")) {
      const id = Number(val.slice(6));
      const tp = topicMap.get(id);
      return { topicId: id, chapterId: tp?.chapterId ?? null };
    }
    if (val.startsWith("chapter:")) {
      return { topicId: null, chapterId: Number(val.slice(8)) };
    }
    return { topicId: null, chapterId: null };
  }

  function resolveLabelForTarget(val: string): string {
    if (val.startsWith("topic:")) {
      return topicMap.get(Number(val.slice(6)))?.title ?? "";
    }
    if (val.startsWith("chapter:")) {
      return chapterMap.get(Number(val.slice(8)))?.title ?? "";
    }
    return "";
  }

  /* ───── Audio File Upload (Direct Vercel Blob CDN OR Local API) ───── */
  async function handleAudioFileSelect(file: File) {
    const looksAudio =
      file.type.startsWith("audio/") || isAllowedAudioFilename(file.name);
    if (!looksAudio) {
      showError(
        "يرجى اختيار ملف صوتي صالح (MP3, M4A, WAV, OGG, AAC, OPUS, WEBM, FLAC)."
      );
      return;
    }
    if (file.size === 0) {
      showError("الملف المختار فارغ.");
      return;
    }
    if (file.size > 300 * 1024 * 1024) {
      showError("حجم الملف الصوتي يتجاوز الحد الأقصى (300 ميجابايت).");
      return;
    }

    setUploading(true);
    setUploadProgress(2);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const detectedDuration = await detectLocalAudioDuration(file);

      let useBlob = directBlobEnabled;
      if (useBlob === null) {
        try {
          const check = await fetch("/api/admin/upload/blob-token").then((r) =>
            r.ok ? r.json() : { directBlobEnabled: false }
          );
          useBlob = Boolean(check.directBlobEnabled);
          setDirectBlobEnabled(useBlob);
        } catch {
          useBlob = false;
        }
      }

      if (useBlob) {
        const extMatch = file.name.toLowerCase().match(/\.[a-z0-9]+$/);
        const ext = extMatch ? extMatch[0] : ".mp3";
        const pathname = `audio/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}${ext}`;

        const blob = await uploadToVercelBlob(pathname, file, {
          access: "public",
          handleUploadUrl: "/api/admin/upload/blob-token",
          contentType: file.type || "audio/mpeg",
          multipart: file.size > 4 * 1024 * 1024,
          onUploadProgress: ({ percentage }) => {
            setUploadProgress(Math.max(3, Math.round(percentage)));
          },
        });

        setUploadedAudio({
          filePath: blob.url,
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: file.type || blob.contentType || "audio/mpeg",
          storageProvider: "vercel-blob",
          durationSeconds: detectedDuration,
        });
      } else {
        const stored = await uploadViaLocalApi(file, setUploadProgress);
        setUploadedAudio({
          filePath: stored.relativePath,
          fileName: file.name,
          fileSizeBytes: stored.sizeBytes,
          mimeType: stored.mimeType,
          storageProvider: stored.storageProvider,
          durationSeconds: detectedDuration,
        });
      }

      // Auto-fill first row title from filename if still blank
      const cleanBaseTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      setRows((prev) =>
        prev.map((r, i) =>
          i === 0 && !r.title.trim() && cleanBaseTitle
            ? { ...r, title: cleanBaseTitle }
            : r
        )
      );

      showNotice(
        `تم رفع الملف الصوتي «${file.name}» بنجاح (${formatAudioFileSize(file.size)}${
          detectedDuration ? ` • المدة ${formatSeconds(detectedDuration)}` : ""
        }). اختر الأستاذ والموضوع ثم اضغط حفظ.`
      );
    } catch (err) {
      showError(
        err instanceof Error ? err.message : "حدث خطأ أثناء رفع الملف الصوتي"
      );
    } finally {
      setUploading(false);
    }
  }

  function updateRow(key: string, patch: Partial<AudioSplitRowDraft>) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        const updated = { ...r, ...patch };
        if (
          patch.targetValue !== undefined &&
          (!r.title.trim() || r.title === resolveLabelForTarget(r.targetValue))
        ) {
          const autoTitle = resolveLabelForTarget(patch.targetValue);
          if (autoTitle) updated.title = autoTitle;
        }
        return updated;
      })
    );
  }

  function addSplitRow() {
    const last = rows[rows.length - 1];
    const nextStart = last?.endText.trim() || "00:00";
    setRows((prev) => [...prev, makeEmptyAudioRow(nextStart)]);
  }

  async function handleSubmitAudios(e: React.FormEvent) {
    e.preventDefault();

    let payloadTeacherId: number | null = null;
    let payloadScholarId: number | null = null;

    if (selectedTeacherId.startsWith("teacher:")) {
      const id = Number(selectedTeacherId.slice(8));
      if (Number.isInteger(id) && id > 0) payloadTeacherId = id;
    } else if (selectedTeacherId.startsWith("scholar:")) {
      const id = Number(selectedTeacherId.slice(8));
      if (Number.isInteger(id) && id > 0) payloadScholarId = id;
    }

    if (!payloadTeacherId && !payloadScholarId) {
      showError("يرجى اختيار الأستاذ الشارح أولاً.");
      return;
    }
    if (!uploadedAudio?.filePath) {
      showError("يرجى رفع ملف صوتي أولاً (أو اختيار ملف مرفوع مسبقاً).");
      return;
    }

    const activeRows = addMode === "single" ? rows.slice(0, 1) : rows;
    const segmentsPayload = [];

    for (let i = 0; i < activeRows.length; i++) {
      const r = activeRows[i]!;
      const title = r.title.trim() || resolveLabelForTarget(r.targetValue);
      if (!title) {
        showError(`يرجى إدخال عنوان أو اختيار موضوع للسطر رقم ${i + 1}.`);
        return;
      }
      const startSec = r.startText.trim()
        ? parseTimestampToSeconds(r.startText)
        : 0;
      if (startSec === null) {
        showError(
          `صيغة وقت البداية في السطر ${i + 1} غير صحيحة (مثال صحيح: 05:30 أو 1:12:00).`
        );
        return;
      }
      const endSec = r.endText.trim()
        ? parseTimestampToSeconds(r.endText)
        : null;
      if (r.endText.trim() && endSec === null) {
        showError(
          `صيغة وقت النهاية في السطر ${i + 1} غير صحيحة (مثال صحيح: 18:45).`
        );
        return;
      }
      if (endSec !== null && endSec <= startSec) {
        showError(
          `في السطر ${i + 1} («${title}»): وقت النهاية يجب أن يكون أكبر من وقت البداية.`
        );
        return;
      }

      const { topicId, chapterId } = parseTarget(r.targetValue);
      segmentsPayload.push({
        title,
        topicId,
        chapterId,
        startSeconds: startSec,
        endSeconds: endSec,
        notes: r.notes.trim() || null,
      });
    }

    setSavingAudios(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/books/${bookId}/audios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(payloadTeacherId ? { teacherId: payloadTeacherId } : {}),
          ...(payloadScholarId ? { scholarId: payloadScholarId } : {}),
          filePath: uploadedAudio.filePath,
          fileSizeBytes: uploadedAudio.fileSizeBytes,
          mimeType: uploadedAudio.mimeType,
          storageProvider: uploadedAudio.storageProvider,
          durationSeconds: uploadedAudio.durationSeconds,
          segments: segmentsPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل حفظ الدروس الصوتية");

      if (json.teacher) {
        const resolvedTeacher: BookTeacherView = json.teacher;
        onTeacherLinked?.(resolvedTeacher);
        setSelectedTeacherId(`teacher:${resolvedTeacher.id}`);
      }

      const added: LessonAudioView[] = json.audios ?? [];
      setAudios((prev) => [...prev, ...added]);
      setUploadedAudio(null);
      setUploadProgress(0);
      setRows([makeEmptyAudioRow("00:00")]);
      if (added[0]) setPreviewAudio(added[0]);

      const linkedPrefix =
        json.teacherCreated && json.teacher?.name
          ? `تم ربط الأستاذ «${json.teacher.name}» بالكتاب و`
          : "";
      showNotice(
        added.length > 1
          ? `${linkedPrefix}تم حفظ وتقسيم الملف الصوتي إلى (${added.length}) أجزاء ومواضيع بنجاح!`
          : `${linkedPrefix}تمت إضافة الدرس الصوتي «${added[0]?.title}» بنجاح!`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : "خطأ أثناء الحفظ");
    } finally {
      setSavingAudios(false);
    }
  }

  function startEditAudio(a: LessonAudioView) {
    setEditingAudioId(a.id);
    setEditTitle(a.title);
    setEditTarget(
      a.topicId
        ? `topic:${a.topicId}`
        : a.chapterId
        ? `chapter:${a.chapterId}`
        : ""
    );
    setEditStart(formatSeconds(a.startSeconds));
    setEditEnd(a.endSeconds !== null ? formatSeconds(a.endSeconds) : "");
    setEditNotes(a.notes ?? "");
  }

  async function handleSaveAudioEdit(a: LessonAudioView) {
    const startSec = editStart.trim() ? parseTimestampToSeconds(editStart) : 0;
    const endSec = editEnd.trim() ? parseTimestampToSeconds(editEnd) : null;
    if (startSec === null || (editEnd.trim() && endSec === null)) {
      showError("صيغة الوقت غير صحيحة (استخدم mm:ss أو hh:mm:ss).");
      return;
    }
    if (endSec !== null && endSec <= startSec) {
      showError("وقت النهاية يجب أن يكون أكبر من وقت البداية.");
      return;
    }
    const { topicId, chapterId } = parseTarget(editTarget);

    try {
      const res = await fetch(`/api/admin/audios/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim() || a.title,
          topicId,
          chapterId,
          startSeconds: startSec,
          endSeconds: endSec,
          notes: editNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل تعديل المقطع الصوتي");
      const updated: LessonAudioView = json.audio;
      setAudios((prev) =>
        prev.map((item) => (item.id === a.id ? updated : item))
      );
      if (previewAudio?.id === a.id) setPreviewAudio(updated);
      setEditingAudioId(null);
      showNotice("تم تحديث بيانات المقطع الصوتي.");
    } catch (err) {
      showError(err instanceof Error ? err.message : "خطأ أثناء التحديث");
    }
  }

  async function handleDeleteAudio(a: LessonAudioView) {
    if (!window.confirm(`هل تريد حذف المقطع الصوتي «${a.title}»؟`)) return;
    try {
      const res = await fetch(`/api/admin/audios/${a.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("فشل الحذف");
      setAudios((prev) => prev.filter((item) => item.id !== a.id));
      if (previewAudio?.id === a.id) setPreviewAudio(null);
      showNotice(`تم حذف المقطع الصوتي «${a.title}».`);
    } catch (err) {
      showError(err instanceof Error ? err.message : "فشل حذف المقطع الصوتي");
    }
  }

  function renderTargetOptions() {
    return (
      <>
        <option value="">— درس صوتي عام للكتاب (بدون ربط بموضوع) —</option>
        {topicsByChapter.map(({ chapter, topics: chTopics }, idx) => (
          <optgroup key={chapter.id} label={`${idx + 1}. ${chapter.title}`}>
            <option value={`chapter:${chapter.id}`}>
              ★ الفصل كاملاً: {chapter.title}
            </option>
            {chTopics.map((tp) => (
              <option key={tp.id} value={`topic:${tp.id}`}>
                • {tp.title}
              </option>
            ))}
          </optgroup>
        ))}
      </>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-soft)]">
        <div>
          <h2 className="text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
            <Headphones className="w-5 h-5 text-[var(--gold)]" />
            <span>الدروس الصوتية المرفوعة — {bookTitle}</span>
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            ارفع ملفات الصوت (MP3 / M4A / WAV / OGG / AAC) مباشرةً على الموقع، واربطها بالأستاذ والموضوع مع إمكانية تقسيم الملف الواحد على عدة مواضيع.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span
            className="px-3 py-1 rounded-full text-white"
            style={{ backgroundColor: "var(--navy)" }}
          >
            {audios.length} مقطع صوتي
          </span>
        </div>
      </div>

      {/* Feedback Alerts */}
      {statusMsg && (
        <div className="rounded-2xl px-4 py-3 text-xs font-semibold bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl px-4 py-3 text-xs font-semibold bg-rose-500/12 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Upload & Multi-Topic Split Form */}
      <form
        onSubmit={handleSubmitAudios}
        className="riwaq-pill rounded-3xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-main)]">
            <Scissors className="w-4 h-4 text-[var(--gold)]" />
            <span>رفع درس صوتي (أو تقسيم ملف صوتي واحد على عدة مواضيع)</span>
          </div>

          <div className="inline-flex rounded-xl p-1 riwaq-pill-soft text-xs font-semibold gap-1">
            <button
              type="button"
              onClick={() => setAddMode("single")}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                addMode === "single"
                  ? "bg-[var(--gold)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              صوت لموضوع واحد
            </button>
            <button
              type="button"
              onClick={() => {
                setAddMode("split");
                if (rows.length < 2) {
                  setRows((prev) => [
                    ...prev,
                    makeEmptyAudioRow(prev[0]?.endText || "15:00"),
                  ]);
                }
              }}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition inline-flex items-center gap-1 ${
                addMode === "split"
                  ? "bg-[var(--gold)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>تقسيم الصوت لعدة مواضيع</span>
            </button>
          </div>
        </div>

        {teachers.length === 0 && scholarsDirectory.length === 0 ? (
          <div className="rounded-2xl p-4 text-xs text-[var(--text-muted)] bg-[var(--gold-soft)] border border-[var(--gold)]/30">
            أضف أستاذاً واحداً على الأقل من تبويب «الدروس المرئية والأساتذة» أو من قسم «المؤلفون والأساتذة» أولاً.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
              {/* Teacher Picker (with automatic scholar linking!) */}
              <div className="md:col-span-5 space-y-1">
                <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                  الأستاذ الشارح *
                </label>
                <select
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  className="w-full riwaq-pill-soft rounded-xl px-3 py-2.5 text-xs text-[var(--text-main)]"
                  required
                >
                  <option value="">اختر الأستاذ...</option>
                  {teachers.length > 0 && (
                    <optgroup label="أساتذة هذا الكتاب">
                      {teachers.map((tr) => (
                        <option key={`t-${tr.id}`} value={`teacher:${tr.id}`}>
                          {tr.name}
                          {tr.title ? ` (${tr.title})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {availableDirectoryGroups.teachersOnly.length > 0 && (
                    <optgroup label="أساتذة من «المؤلفون والأساتذة» (يُربط بالكتاب تلقائياً)">
                      {availableDirectoryGroups.teachersOnly.map((sc) => (
                        <option key={`s-${sc.id}`} value={`scholar:${sc.id}`}>
                          ★ {sc.name}
                          {sc.title ? ` (${sc.title})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {availableDirectoryGroups.bothRole.length > 0 && (
                    <optgroup label="مؤلفون وأساتذة من الدليل (يُربط تلقائياً)">
                      {availableDirectoryGroups.bothRole.map((sc) => (
                        <option key={`sb-${sc.id}`} value={`scholar:${sc.id}`}>
                          {sc.name}
                          {sc.title ? ` (${sc.title})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {availableDirectoryGroups.authorsOnly.length > 0 && (
                    <optgroup label="مؤلفون وأعلام آخرون من الدليل">
                      {availableDirectoryGroups.authorsOnly.map((sc) => (
                        <option key={`sa-${sc.id}`} value={`scholar:${sc.id}`}>
                          {sc.name}
                          {sc.title ? ` (${sc.title})` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {/* Direct Audio File Upload Dropzone */}
              <div className="md:col-span-7 space-y-2">
                <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                  ملف الصوت (يُرفع مباشرةً على الموقع — حتى 300 م.ب) *
                </label>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.m4a,.wav,.ogg,.oga,.opus,.aac,.webm,.flac,.amr"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAudioFileSelect(f);
                    e.target.value = "";
                  }}
                />

                {!uploadedAudio ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleAudioFileSelect(f);
                    }}
                    onClick={() => !uploading && fileInputRef.current?.click()}
                    className={`rounded-2xl border-2 border-dashed p-4 text-center transition cursor-pointer ${
                      uploading
                        ? "border-[var(--gold)] bg-[var(--gold-soft)]/50 cursor-wait"
                        : "border-[var(--border-soft)] hover:border-[var(--gold)] riwaq-pill-soft"
                    }`}
                  >
                    {uploading ? (
                      <div className="space-y-2 py-1">
                        <div className="flex items-center justify-center gap-2 text-xs font-bold text-[var(--gold-dark)]">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جاري رفع الملف الصوتي على الموقع... {uploadProgress}%</span>
                        </div>
                        <div className="w-full max-w-xs mx-auto h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-200"
                            style={{
                              width: `${uploadProgress}%`,
                              background:
                                "linear-gradient(90deg, #B89146 0%, #E8CC8C 100%)",
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 text-xs">
                        <div className="w-10 h-10 rounded-xl bg-[var(--gold-soft)] flex items-center justify-center shrink-0">
                          <Upload className="w-5 h-5 text-[var(--gold-dark)]" />
                        </div>
                        <div className="text-center sm:text-start">
                          <div className="font-bold text-[var(--text-main)]">
                            اضغط لاختيار ملف صوتي أو اسحبه وأفلته هنا
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            يدعم MP3, M4A, WAV, OGG, AAC, OPUS, WEBM — يُشغَّل في «مشغّل صوت رِواق»
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="riwaq-pill-soft rounded-2xl p-3 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
                        <FileAudio className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--text-main)] truncate">
                          {uploadedAudio.fileName}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          {uploadedAudio.fileSizeBytes && (
                            <span dir="ltr" className="font-mono">
                              {formatAudioFileSize(uploadedAudio.fileSizeBytes)}
                            </span>
                          )}
                          {uploadedAudio.durationSeconds && (
                            <span dir="ltr" className="font-mono text-[var(--gold-dark)]">
                              المدة: {formatSeconds(uploadedAudio.durationSeconds)}
                            </span>
                          )}
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            ✓ مرفوع وجاهز للحفظ
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold riwaq-pill hover:border-[var(--gold)] cursor-pointer"
                      >
                        تغيير الملف
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedAudio(null);
                          setUploadProgress(0);
                        }}
                        className="p-1.5 rounded-xl riwaq-pill hover:border-rose-400 text-rose-500 cursor-pointer"
                        title="إزالة"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Reuse previously uploaded audio in this book to add extra topic splits */}
                {!uploadedAudio && existingUploadedFiles.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      أو اختر ملفاً مرفوعاً مسبقاً لتقسيمه:
                    </span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const hit = existingUploadedFiles.find(
                          (a) => a.filePath === e.target.value
                        );
                        if (hit) {
                          setUploadedAudio({
                            filePath: hit.filePath,
                            fileName: hit.title,
                            fileSizeBytes: hit.fileSizeBytes,
                            mimeType: hit.mimeType,
                            storageProvider: hit.filePath.startsWith("https://")
                              ? "vercel-blob"
                              : "local",
                            durationSeconds: hit.durationSeconds,
                          });
                        }
                      }}
                      className="riwaq-pill rounded-xl px-2.5 py-1 text-[11px] text-[var(--text-main)] max-w-xs"
                    >
                      <option value="">— اختر من الملفات المرفوعة —</option>
                      {existingUploadedFiles.map((a) => (
                        <option key={a.filePath} value={a.filePath}>
                          {a.title}
                          {a.durationSeconds
                            ? ` (${formatSeconds(a.durationSeconds)})`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Single Row OR Multi-Topic Split Rows */}
            <div className="space-y-2.5">
              {(addMode === "single" ? rows.slice(0, 1) : rows).map((r, idx) => (
                <div
                  key={r.key}
                  className="riwaq-pill-soft rounded-2xl p-3.5 border border-[var(--border-soft)] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--gold-dark)]">
                      {addMode === "split"
                        ? `الجزء / الموضوع #${idx + 1} داخل نفس الملف الصوتي`
                        : "تفاصيل الدرس الصوتي ونطاقه الزمني"}
                    </span>
                    {addMode === "split" && rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) => prev.filter((item) => item.key !== r.key))
                        }
                        className="text-rose-500 hover:opacity-80 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف السطر</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                    <div className="md:col-span-5 space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">
                        الموضوع / الفصل المرتبط
                      </label>
                      <select
                        value={r.targetValue}
                        onChange={(e) =>
                          updateRow(r.key, { targetValue: e.target.value })
                        }
                        className="w-full riwaq-pill rounded-xl px-2.5 py-2 text-xs text-[var(--text-main)]"
                      >
                        {renderTargetOptions()}
                      </select>
                    </div>

                    <div className="md:col-span-3 space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">
                        عنوان الدرس الصوتي *
                      </label>
                      <input
                        type="text"
                        value={r.title}
                        onChange={(e) => updateRow(r.key, { title: e.target.value })}
                        placeholder="يُملأ تلقائياً أو اكتب عنواناً"
                        className="w-full riwaq-pill rounded-xl px-2.5 py-2 text-xs text-[var(--text-main)]"
                      />
                    </div>

                    <div className="md:col-span-2 space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">
                        من (دقيقة:ثانية)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={r.startText}
                        onChange={(e) =>
                          updateRow(r.key, { startText: e.target.value })
                        }
                        placeholder="00:00"
                        className="w-full riwaq-pill rounded-xl px-2.5 py-2 text-xs font-mono text-[var(--text-main)]"
                      />
                    </div>

                    <div className="md:col-span-2 space-y-1">
                      <label className="text-[11px] text-[var(--text-muted)]">
                        إلى (اختياري)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={r.endText}
                        onChange={(e) => updateRow(r.key, { endText: e.target.value })}
                        placeholder="لنهاية الصوت"
                        className="w-full riwaq-pill rounded-xl px-2.5 py-2 text-xs font-mono text-[var(--text-main)]"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={r.notes}
                    onChange={(e) => updateRow(r.key, { notes: e.target.value })}
                    placeholder="ملاحظة مختصرة تظهر للطالب أسفل مشغّل الصوت (اختياري)"
                    className="w-full riwaq-pill rounded-xl px-3 py-1.5 text-xs text-[var(--text-main)]"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {addMode === "split" ? (
                <button
                  type="button"
                  onClick={addSplitRow}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold riwaq-pill-soft hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة موضوع / جزء آخر من نفس الصوت</span>
                </button>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)]">
                  تلميح: إذا كان الملف الصوتي يشرح أكثر من موضوع، اختر «تقسيم الصوت لعدة مواضيع» أعلاه.
                </span>
              )}

              <button
                type="submit"
                disabled={savingAudios || uploading || !uploadedAudio}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95 disabled:opacity-50 shadow-sm"
                style={{ backgroundColor: "var(--gold)" }}
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingAudios
                    ? "جاري الحفظ..."
                    : addMode === "split"
                    ? `حفظ (${rows.length}) أجزاء صوتية`
                    : "حفظ الدرس الصوتي"}
                </span>
              </button>
            </div>
          </>
        )}
      </form>

      {/* Live Preview Box */}
      {previewAudio && (
        <div className="riwaq-pill rounded-3xl p-4 sm:p-5 space-y-3 border border-[var(--gold)]/40">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-[var(--gold-dark)] flex items-center gap-1.5">
              <Play className="w-4 h-4" />
              <span>معاينة حية داخل «مشغّل صوت رِواق المخصّص»</span>
            </div>
            <button
              type="button"
              onClick={() => setPreviewAudio(null)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق المعاينة</span>
            </button>
          </div>

          <RiwaqAudioPlayer
            audio={previewAudio}
            teacherName={teacherMap.get(previewAudio.teacherId)?.name}
            teacherTitle={teacherMap.get(previewAudio.teacherId)?.title}
            siblingSegments={audios
              .filter(
                (a) =>
                  a.teacherId === previewAudio.teacherId &&
                  a.filePath === previewAudio.filePath
              )
              .sort((a, b) => a.startSeconds - b.startSeconds)
              .map((a) => ({
                audioId: a.id,
                topicId: a.topicId,
                title: a.title,
                topicTitle: a.topicId ? topicMap.get(a.topicId)?.title : null,
                startSeconds: a.startSeconds,
                endSeconds: a.endSeconds,
              }))}
            onSelectSegment={(seg) => {
              const found = audios.find((a) => a.id === seg.audioId);
              if (found) setPreviewAudio(found);
            }}
          />
        </div>
      )}

      {/* Existing Audio Lessons List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-[var(--text-main)]">
            قائمة الدروس الصوتية المضافة ({filteredAudios.length})
          </div>

          {teachers.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setFilterTeacherId("all")}
                className={`px-3 py-1 rounded-full cursor-pointer transition ${
                  filterTeacherId === "all"
                    ? "bg-[var(--navy)] text-white font-semibold"
                    : "riwaq-pill text-[var(--text-muted)]"
                }`}
              >
                الكل ({audios.length})
              </button>
              {teachers.map((tr) => {
                const cnt = audios.filter((a) => a.teacherId === tr.id).length;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setFilterTeacherId(String(tr.id))}
                    className={`px-3 py-1 rounded-full cursor-pointer transition ${
                      filterTeacherId === String(tr.id)
                        ? "bg-[var(--gold)] text-white font-semibold"
                        : "riwaq-pill text-[var(--text-muted)]"
                    }`}
                  >
                    {tr.name} ({cnt})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {filteredAudios.length === 0 ? (
          <div className="riwaq-pill-soft rounded-2xl p-6 text-center text-xs text-[var(--text-muted)]">
            لا توجد دروس صوتية مرفوعة لهذا الكتاب بعد.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredAudios.map((a) => {
              const tr = teacherMap.get(a.teacherId);
              const tp = a.topicId ? topicMap.get(a.topicId) : null;
              const ch = a.chapterId ? chapterMap.get(a.chapterId) : null;
              const isEditing = editingAudioId === a.id;
              const resolvedUrl = getFileUrl(a.filePath) ?? a.filePath;

              return (
                <div
                  key={a.id}
                  className="riwaq-pill rounded-2xl p-3.5 space-y-2.5 border border-[var(--border-soft)]"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="عنوان المقطع الصوتي"
                          className="md:col-span-5 riwaq-pill-soft rounded-xl px-3 py-1.5 text-xs"
                        />
                        <select
                          value={editTarget}
                          onChange={(e) => setEditTarget(e.target.value)}
                          className="md:col-span-4 riwaq-pill-soft rounded-xl px-2.5 py-1.5 text-xs"
                        >
                          {renderTargetOptions()}
                        </select>
                        <input
                          type="text"
                          dir="ltr"
                          value={editStart}
                          onChange={(e) => setEditStart(e.target.value)}
                          placeholder="من 00:00"
                          className="md:col-span-1 riwaq-pill-soft rounded-xl px-2 py-1.5 text-xs font-mono"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={editEnd}
                          onChange={(e) => setEditEnd(e.target.value)}
                          placeholder="إلى"
                          className="md:col-span-2 riwaq-pill-soft rounded-xl px-2 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <input
                        type="text"
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="ملاحظة للطالب (اختياري)"
                        className="w-full riwaq-pill-soft rounded-xl px-3 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveAudioEdit(a)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>حفظ التعديلات</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingAudioId(null)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold riwaq-pill-soft cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => setPreviewAudio(a)}
                          className="w-12 h-12 rounded-xl bg-[var(--navy)] flex items-center justify-center shrink-0 border border-[#C6A15B]/35 cursor-pointer hover:opacity-90 transition"
                          title="تشغيل المعاينة"
                        >
                          <Headphones className="w-5 h-5 text-[#E3C582]" />
                        </button>

                        <div className="min-w-0 space-y-1">
                          <div className="text-sm font-bold text-[var(--text-main)] truncate">
                            {a.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            {tr && (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--navy)] text-white font-semibold">
                                {tr.name}
                              </span>
                            )}
                            {tp ? (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold">
                                الموضوع: {tp.title}
                              </span>
                            ) : ch ? (
                              <span className="px-2 py-0.5 rounded-full bg-[var(--gold-soft)] text-[var(--gold-dark)]">
                                الفصل: {ch.title}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full riwaq-pill-soft text-[var(--text-muted)]">
                                درس عام للكتاب
                              </span>
                            )}
                            {(a.startSeconds > 0 || a.endSeconds !== null) && (
                              <span
                                dir="ltr"
                                className="px-2 py-0.5 rounded-full riwaq-pill-soft font-mono text-[var(--text-muted)] inline-flex items-center gap-1"
                              >
                                <Clock className="w-3 h-3" />
                                {formatSeconds(a.startSeconds)}
                                {a.endSeconds !== null
                                  ? ` – ${formatSeconds(a.endSeconds)}`
                                  : " →"}
                              </span>
                            )}
                            {a.fileSizeBytes && (
                              <span
                                dir="ltr"
                                className="px-2 py-0.5 rounded-full riwaq-pill-soft font-mono text-[var(--text-muted)]"
                              >
                                {formatAudioFileSize(a.fileSizeBytes)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewAudio(a)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold riwaq-pill-soft hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>معاينة</span>
                        </button>
                        <a
                          href={getDownloadHref(resolvedUrl, `${a.title}.mp3`)}
                          download
                          className="p-1.5 rounded-xl riwaq-pill-soft hover:border-[var(--gold)]"
                          title="تحميل الملف"
                        >
                          <Download className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        </a>
                        <button
                          type="button"
                          onClick={() => startEditAudio(a)}
                          className="p-1.5 rounded-xl riwaq-pill-soft hover:border-[var(--gold)] cursor-pointer"
                          title="تعديل"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAudio(a)}
                          className="p-1.5 rounded-xl riwaq-pill-soft hover:border-rose-400 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
