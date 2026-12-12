"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { upload as uploadToVercelBlob } from "@vercel/blob/client";
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Layers,
  Loader2,
  Play,
  Plus,
  Save,
  Scissors,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { normalizeArabic } from "@/lib/arabic";
import { formatAudioFileSize } from "@/lib/audio";
import {
  detectVideoSource,
  formatSeconds,
  getYouTubeThumbnail,
  isAllowedVideoFilename,
  parseTimestampToSeconds,
  type BookTeacherView,
  type LessonVideoView,
  type VideoSourceType,
} from "@/lib/video";
import { RiwaqVideoPlayer } from "@/components/riwaq-video-player";

export interface AdminTopicOption {
  id: number;
  chapterId: number;
  chapterTitle: string;
  title: string;
}

export interface AdminChapterOption {
  id: number;
  title: string;
}

export interface AdminScholarOption {
  id: number;
  name: string;
  title: string | null;
  role: string;
  youtubeUrl?: string | null;
}

interface SplitRowDraft {
  key: string;
  targetValue: string; // "" | "topic:123" | "chapter:45"
  title: string;
  startText: string;
  endText: string;
  notes: string;
}

function makeEmptyRow(prevEnd = "00:00"): SplitRowDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    targetValue: "",
    title: "",
    startText: prevEnd,
    endText: "",
    notes: "",
  };
}

export function BookVideosManager({
  bookId,
  bookTitle,
  chapters,
  topics,
  scholarsDirectory = [],
  initialTeachers,
  initialVideos,
  embedded = false,
  onTeachersChange,
}: {
  bookId: number;
  bookTitle: string;
  chapters: AdminChapterOption[];
  topics: AdminTopicOption[];
  scholarsDirectory?: AdminScholarOption[];
  initialTeachers: BookTeacherView[];
  initialVideos: LessonVideoView[];
  embedded?: boolean;
  onTeachersChange?: (teachers: BookTeacherView[]) => void;
}) {
  const [teachers, setTeachers] = useState<BookTeacherView[]>(initialTeachers);
  const [videos, setVideos] = useState<LessonVideoView[]>(initialVideos);

  useEffect(() => {
    setTeachers(initialTeachers);
  }, [initialTeachers]);

  useEffect(() => {
    fetch("/api/admin/upload/blob-token")
      .then((r) => (r.ok ? r.json() : { directBlobEnabled: false }))
      .then((j) => setDirectBlobEnabled(Boolean(j.directBlobEnabled)))
      .catch(() => setDirectBlobEnabled(false));
  }, []);

  async function uploadVideoFile(
    file: File,
    mode: "direct-source" | "download-attachment"
  ) {
    const looksVideo =
      file.type.startsWith("video/") || isAllowedVideoFilename(file.name);
    if (!looksVideo) {
      showError("يرجى اختيار ملف فيديو صالح (MP4, WebM, MOV, M4V).");
      return;
    }
    if (file.size === 0) {
      showError("الملف المختار فارغ.");
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      showError("حجم الفيديو يتجاوز الحد الأقصى (500 م.ب).");
      return;
    }

    setUploadingVideo(true);
    setUploadVideoPct(2);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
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

      let uploadedPath = "";
      if (useBlob) {
        const extMatch = file.name.toLowerCase().match(/\.[a-z0-9]+$/);
        const ext = extMatch ? extMatch[0] : ".mp4";
        const pathname = `videos/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}${ext}`;

        const blob = await uploadToVercelBlob(pathname, file, {
          access: "public",
          handleUploadUrl: "/api/admin/upload/blob-token",
          contentType: file.type || "video/mp4",
          multipart: file.size > 4 * 1024 * 1024,
          onUploadProgress: ({ percentage }) => {
            setUploadVideoPct(Math.max(3, Math.round(percentage)));
          },
        });
        uploadedPath = blob.url;
      } else {
        uploadedPath = await new Promise<string>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/admin/upload");
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && ev.total > 0) {
              setUploadVideoPct(
                Math.min(99, Math.round((ev.loaded / ev.total) * 100))
              );
            }
          };
          xhr.onload = () => {
            try {
              const json = JSON.parse(xhr.responseText || "{}");
              if (xhr.status >= 200 && xhr.status < 300) {
                setUploadVideoPct(100);
                resolve(json.relativePath);
              } else {
                reject(new Error(json.error || `فشل رفع الفيديو (${xhr.status})`));
              }
            } catch {
              reject(new Error("استجابة غير صالحة من السيرفر أثناء رفع الفيديو"));
            }
          };
          xhr.onerror = () => reject(new Error("تعذّر الاتصال أثناء رفع الفيديو"));
          const fd = new FormData();
          fd.append("file", file);
          fd.append("category", "videos");
          xhr.send(fd);
        });
      }

      if (mode === "direct-source") {
        setVideoUrl(uploadedPath);
        setDownloadFilePath(uploadedPath);
        setDownloadFileSizeBytes(file.size);
        setDownloadFileName(file.name);
        showNotice(
          `تم رفع الفيديو «${file.name}» (${formatAudioFileSize(file.size)}) — جاهز للحفظ مع دعم التنزيل داخل التطبيق والهاتف!`
        );
      } else {
        setDownloadFilePath(uploadedPath);
        setDownloadFileSizeBytes(file.size);
        setDownloadFileName(file.name);
        showNotice(
          `تم إرفاق ملف التحميل «${file.name}» (${formatAudioFileSize(file.size)}) — سيتمكّن الطالب من تنزيل هذا الدرس داخل التطبيق والهاتف!`
        );
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : "فشل رفع ملف الفيديو");
    } finally {
      setUploadingVideo(false);
    }
  }

  function updateTeachers(
    updater: (prev: BookTeacherView[]) => BookTeacherView[]
  ) {
    setTeachers((prev) => {
      const next = updater(prev);
      onTeachersChange?.(next);
      return next;
    });
  }

  // Teacher Add Form
  const [pickedScholarId, setPickedScholarId] = useState<string>("");
  const [teacherName, setTeacherName] = useState("");
  const [teacherTitle, setTeacherTitle] = useState("");
  const [teacherPlaylist, setTeacherPlaylist] = useState("");
  const [teacherBio, setTeacherBio] = useState("");
  const [savingTeacher, setSavingTeacher] = useState(false);

  // Teacher Inline Edit
  const [editingTeacherId, setEditingTeacherId] = useState<number | null>(null);
  const [editTeacherName, setEditTeacherName] = useState("");
  const [editTeacherTitle, setEditTeacherTitle] = useState("");
  const [editTeacherPlaylist, setEditTeacherPlaylist] = useState("");

  // Video Add / Multi-Topic Split Form
  // Value format: "teacher:<bookTeacherId>" | "scholar:<scholarId>" | ""
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    initialTeachers[0] ? `teacher:${initialTeachers[0].id}` : ""
  );
  const [videoUrl, setVideoUrl] = useState("");
  const [downloadFilePath, setDownloadFilePath] = useState<string | null>(null);
  const [downloadFileSizeBytes, setDownloadFileSizeBytes] = useState<number | null>(null);
  const [downloadFileName, setDownloadFileName] = useState<string | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadVideoPct, setUploadVideoPct] = useState(0);
  const [directBlobEnabled, setDirectBlobEnabled] = useState<boolean | null>(null);
  const directVideoInputRef = useRef<HTMLInputElement>(null);
  const attachMp4InputRef = useRef<HTMLInputElement>(null);
  const [addMode, setAddMode] = useState<"single" | "split">("single");
  const [rows, setRows] = useState<SplitRowDraft[]>([makeEmptyRow("00:00")]);
  const [savingVideos, setSavingVideos] = useState(false);

  // List filter, inline preview, & inline edit
  const [filterTeacherId, setFilterTeacherId] = useState<string>("all");
  const [previewVideo, setPreviewVideo] = useState<LessonVideoView | null>(null);
  const [editingVideoId, setEditingVideoId] = useState<number | null>(null);
  const [editVidTitle, setEditVidTitle] = useState("");
  const [editVidUrl, setEditVidUrl] = useState("");
  const [editVidTarget, setEditVidTarget] = useState("");
  const [editVidStart, setEditVidStart] = useState("00:00");
  const [editVidEnd, setEditVidEnd] = useState("");
  const [editVidNotes, setEditVidNotes] = useState("");

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const detectedPreview = useMemo(() => {
    if (!videoUrl.trim()) return null;
    return detectVideoSource(videoUrl);
  }, [videoUrl]);

  const teacherMap = useMemo(
    () => new Map(teachers.map((t) => [t.id, t])),
    [teachers]
  );

  // Scholars from «المؤلفون والأساتذة» NOT yet linked to this book — with teachers first!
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
      // Show newest-added dedicated teachers right at the top
      teachersOnly: unlinked
        .filter((s) => s.role === "teacher")
        .sort((a, b) => b.id - a.id),
      bothRole: unlinked.filter((s) => s.role === "both"),
      authorsOnly: unlinked.filter((s) => s.role === "author"),
    };
  }, [scholarsDirectory, teachers]);

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );
  const topicMap = useMemo(
    () => new Map(topics.map((tp) => [tp.id, tp])),
    [topics]
  );

  const topicsByChapter = useMemo(() => {
    return chapters.map((ch) => ({
      chapter: ch,
      topics: topics.filter((tp) => tp.chapterId === ch.id),
    }));
  }, [chapters, topics]);

  const filteredVideos = useMemo(() => {
    if (filterTeacherId === "all") return videos;
    const tid = Number(filterTeacherId);
    return videos.filter((v) => v.teacherId === tid);
  }, [videos, filterTeacherId]);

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

  /* ───── Teachers CRUD ───── */
  async function handleAddTeacher(e: React.FormEvent) {
    e.preventDefault();
    if (!teacherName.trim()) {
      showError("يرجى إدخال اسم الأستاذ.");
      return;
    }
    setSavingTeacher(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/books/${bookId}/teachers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scholarId: pickedScholarId ? Number(pickedScholarId) : null,
          name: teacherName.trim(),
          title: teacherTitle.trim() || null,
          playlistUrl: teacherPlaylist.trim() || null,
          bio: teacherBio.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل إضافة الأستاذ");
      const created: BookTeacherView = json.teacher;
      updateTeachers((prev) =>
        prev.some((t) => t.id === created.id) ? prev : [...prev, created]
      );
      setSelectedTeacherId(`teacher:${created.id}`);
      setPickedScholarId("");
      setTeacherName("");
      setTeacherTitle("");
      setTeacherPlaylist("");
      setTeacherBio("");
      showNotice(
        json.alreadyLinked
          ? `الأستاذ «${created.name}» مرتبط بهذا الكتاب مسبقاً — تم تحديده للإضافة أدناه.`
          : `تمت إضافة الأستاذ «${created.name}» للكتاب وتحديده لإضافة الفيديوهات أدناه.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setSavingTeacher(false);
    }
  }

  async function handleQuickLinkScholar(sc: AdminScholarOption) {
    setSavingTeacher(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/books/${bookId}/teachers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scholarId: sc.id,
          name: sc.name,
          title: sc.title || null,
          playlistUrl: sc.youtubeUrl || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل ربط الأستاذ بالكتاب");
      const created: BookTeacherView = json.teacher;
      updateTeachers((prev) =>
        prev.some((t) => t.id === created.id) ? prev : [...prev, created]
      );
      setSelectedTeacherId(`teacher:${created.id}`);
      showNotice(
        `تم ربط الأستاذ «${created.name}» بهذا الكتاب وتحديده جاهزاً لإضافة الدروس المرئية أدناه.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setSavingTeacher(false);
    }
  }

  async function handleSaveTeacherEdit(id: number) {
    if (!editTeacherName.trim()) return;
    try {
      const res = await fetch(`/api/admin/teachers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editTeacherName.trim(),
          title: editTeacherTitle.trim() || null,
          playlistUrl: editTeacherPlaylist.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل تحديث الأستاذ");
      updateTeachers((prev) =>
        prev.map((t) => (t.id === id ? json.teacher : t))
      );
      setEditingTeacherId(null);
      showNotice("تم تحديث بيانات الأستاذ.");
    } catch (err) {
      showError(err instanceof Error ? err.message : "خطأ في التحديث");
    }
  }

  async function handleDeleteTeacher(t: BookTeacherView) {
    const count = videos.filter((v) => v.teacherId === t.id).length;
    const ok = window.confirm(
      count > 0
        ? `سيؤدي حذف الأستاذ «${t.name}» إلى حذف (${count}) فيديو وكافة صوتياته المرتبطة به. هل أنت متأكد؟`
        : `هل تريد حذف الأستاذ «${t.name}» (وكافة دروسه المرتبطة بهذا الكتاب)؟`
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/admin/teachers/${t.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "فشل حذف الأستاذ");
      }
      updateTeachers((prev) => prev.filter((item) => item.id !== t.id));
      setVideos((prev) => prev.filter((v) => v.teacherId !== t.id));
      if (selectedTeacherId === `teacher:${t.id}`) {
        const nextFirst = teachers.find((item) => item.id !== t.id);
        setSelectedTeacherId(nextFirst ? `teacher:${nextFirst.id}` : "");
      }
      if (previewVideo?.teacherId === t.id) setPreviewVideo(null);
      showNotice(`تم حذف الأستاذ «${t.name}».`);
    } catch (err) {
      showError(err instanceof Error ? err.message : "فشل الحذف");
    }
  }

  /* ───── Videos & Multi-Topic Split CRUD ───── */
  function updateRow(key: string, patch: Partial<SplitRowDraft>) {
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
    setRows((prev) => [...prev, makeEmptyRow(nextStart)]);
  }

  async function handleSubmitVideos(e: React.FormEvent) {
    e.preventDefault();
    let payloadTeacherId: number | null = null;
    let payloadScholarId: number | null = null;

    if (selectedTeacherId.startsWith("teacher:")) {
      const id = Number(selectedTeacherId.slice(8));
      if (Number.isInteger(id) && id > 0) payloadTeacherId = id;
    } else if (selectedTeacherId.startsWith("scholar:")) {
      const id = Number(selectedTeacherId.slice(8));
      if (Number.isInteger(id) && id > 0) payloadScholarId = id;
    } else if (selectedTeacherId) {
      const id = Number(selectedTeacherId);
      if (Number.isInteger(id) && id > 0) payloadTeacherId = id;
    }

    if (!payloadTeacherId && !payloadScholarId) {
      showError("يرجى اختيار الأستاذ الشارح أولاً.");
      return;
    }
    if (!videoUrl.trim()) {
      showError("يرجى لصق رابط فيديو يوتيوب أو رابط مباشر.");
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

    setSavingVideos(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/books/${bookId}/videos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(payloadTeacherId ? { teacherId: payloadTeacherId } : {}),
          ...(payloadScholarId ? { scholarId: payloadScholarId } : {}),
          videoUrl: videoUrl.trim(),
          downloadFilePath: downloadFilePath || null,
          downloadFileSizeBytes: downloadFileSizeBytes ?? null,
          segments: segmentsPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل حفظ الدروس المرئية");

      if (json.teacher) {
        const resolvedTeacher: BookTeacherView = json.teacher;
        updateTeachers((prev) =>
          prev.some((t) => t.id === resolvedTeacher.id)
            ? prev
            : [...prev, resolvedTeacher]
        );
        setSelectedTeacherId(`teacher:${resolvedTeacher.id}`);
      }

      const added: LessonVideoView[] = (json.videos ?? []).map(
        (v: LessonVideoView) => ({
          ...v,
          sourceType: (v.sourceType === "direct"
            ? "direct"
            : "youtube") as VideoSourceType,
        })
      );
      setVideos((prev) => [...prev, ...added]);
      setVideoUrl("");
      setDownloadFilePath(null);
      setDownloadFileSizeBytes(null);
      setDownloadFileName(null);
      setUploadVideoPct(0);
      setRows([makeEmptyRow("00:00")]);
      if (added[0]) setPreviewVideo(added[0]);
      const linkedPrefix =
        json.teacherCreated && json.teacher?.name
          ? `تم ربط الأستاذ «${json.teacher.name}» بالكتاب و`
          : "";
      showNotice(
        added.length > 1
          ? `${linkedPrefix}تم حفظ وتقسيم الفيديو إلى (${added.length}) أجزاء ومواضيع بنجاح!`
          : `${linkedPrefix}تمت إضافة الدرس المرئي «${added[0]?.title}» بنجاح!`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : "خطأ أثناء الحفظ");
    } finally {
      setSavingVideos(false);
    }
  }

  function startEditVideo(v: LessonVideoView) {
    setEditingVideoId(v.id);
    setEditVidTitle(v.title);
    setEditVidUrl(v.videoUrl);
    setEditVidTarget(
      v.topicId
        ? `topic:${v.topicId}`
        : v.chapterId
        ? `chapter:${v.chapterId}`
        : ""
    );
    setEditVidStart(formatSeconds(v.startSeconds));
    setEditVidEnd(v.endSeconds !== null ? formatSeconds(v.endSeconds) : "");
    setEditVidNotes(v.notes ?? "");
  }

  async function handleSaveVideoEdit(v: LessonVideoView) {
    const startSec = editVidStart.trim()
      ? parseTimestampToSeconds(editVidStart)
      : 0;
    const endSec = editVidEnd.trim()
      ? parseTimestampToSeconds(editVidEnd)
      : null;
    if (startSec === null || (editVidEnd.trim() && endSec === null)) {
      showError("صيغة الوقت غير صحيحة (استخدم mm:ss أو hh:mm:ss).");
      return;
    }
    if (endSec !== null && endSec <= startSec) {
      showError("وقت النهاية يجب أن يكون أكبر من وقت البداية.");
      return;
    }
    const { topicId, chapterId } = parseTarget(editVidTarget);

    try {
      const res = await fetch(`/api/admin/videos/${v.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editVidTitle.trim() || v.title,
          videoUrl: editVidUrl.trim() || v.videoUrl,
          topicId,
          chapterId,
          startSeconds: startSec,
          endSeconds: endSec,
          notes: editVidNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل تعديل الفيديو");
      const updated: LessonVideoView = {
        ...json.video,
        sourceType:
          json.video.sourceType === "direct" ? "direct" : "youtube",
      };
      setVideos((prev) =>
        prev.map((item) => (item.id === v.id ? updated : item))
      );
      if (previewVideo?.id === v.id) setPreviewVideo(updated);
      setEditingVideoId(null);
      showNotice("تم تحديث بيانات المقطع المرئي.");
    } catch (err) {
      showError(err instanceof Error ? err.message : "خطأ أثناء التحديث");
    }
  }

  async function handleDeleteVideo(v: LessonVideoView) {
    if (!window.confirm(`هل تريد حذف المقطع «${v.title}»؟`)) return;
    try {
      const res = await fetch(`/api/admin/videos/${v.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("فشل الحذف");
      setVideos((prev) => prev.filter((item) => item.id !== v.id));
      if (previewVideo?.id === v.id) setPreviewVideo(null);
      showNotice(`تم حذف «${v.title}».`);
    } catch (err) {
      showError(err instanceof Error ? err.message : "فشل حذف المقطع");
    }
  }

  function renderTargetOptions() {
    return (
      <>
        <option value="">— درس عام للكتاب (بدون ربط بموضوع) —</option>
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
    <section
      className={embedded ? "space-y-6" : "riwaq-card p-5 sm:p-6 space-y-6"}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-soft)]">
        <div>
          <h2 className="text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
            <Video className="w-5 h-5 text-[var(--gold)]" />
            <span>دروس التدريس المرئية والأساتذة — {bookTitle}</span>
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            أضف أكثر من أستاذ للكتاب، واربط روابط اليوتيوب (أو الفيديوهات المباشرة) بالمواضيع، وقسّم الفيديو الواحد على عدة مواضيع بدقة التوقيت.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="px-3 py-1 rounded-full riwaq-pill text-[var(--gold-dark)]">
            {teachers.length} أستاذ
          </span>
          <span
            className="px-3 py-1 rounded-full text-white"
            style={{ backgroundColor: "var(--navy)" }}
          >
            {videos.length} مقطع مرئي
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

      {/* ─── STEP 1: Teachers Management ─── */}
      <div className="riwaq-pill rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-main)]">
          <Users className="w-4 h-4 text-[var(--gold)]" />
          <span>1. أساتذة ومدرّسو الكتاب</span>
        </div>

        {/* Existing Teachers Cards */}
        {teachers.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {teachers.map((tr) => {
              const count = videos.filter((v) => v.teacherId === tr.id).length;
              const isEditing = editingTeacherId === tr.id;
              return (
                <div
                  key={tr.id}
                  className="riwaq-pill-soft rounded-2xl p-3.5 space-y-2 border border-[var(--border-soft)]"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editTeacherName}
                        onChange={(e) => setEditTeacherName(e.target.value)}
                        placeholder="اسم الأستاذ"
                        className="w-full riwaq-pill rounded-xl px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={editTeacherTitle}
                        onChange={(e) => setEditTeacherTitle(e.target.value)}
                        placeholder="الصفة / الحوزة (اختياري)"
                        className="w-full riwaq-pill rounded-xl px-3 py-1.5 text-xs"
                      />
                      <input
                        type="url"
                        value={editTeacherPlaylist}
                        onChange={(e) => setEditTeacherPlaylist(e.target.value)}
                        placeholder="رابط قائمة التشغيل على يوتيوب (اختياري)"
                        className="w-full riwaq-pill rounded-xl px-3 py-1.5 text-xs"
                        dir="ltr"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveTeacherEdit(tr.id)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>حفظ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTeacherId(null)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold riwaq-pill cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-bold text-[var(--text-main)]">
                          {tr.name}
                        </div>
                        {tr.title && (
                          <div className="text-xs text-[var(--text-muted)]">
                            {tr.title}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[var(--gold-dark)]">
                          <span>{count} مقطع فيديو</span>
                          {tr.playlistUrl && (
                            <a
                              href={tr.playlistUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 underline hover:opacity-80"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>قائمة التشغيل</span>
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTeacherId(tr.id);
                            setEditTeacherName(tr.name);
                            setEditTeacherTitle(tr.title ?? "");
                            setEditTeacherPlaylist(tr.playlistUrl ?? "");
                          }}
                          className="p-1.5 rounded-lg riwaq-pill hover:border-[var(--gold)] cursor-pointer"
                          title="تعديل"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTeacher(tr)}
                          className="p-1.5 rounded-lg riwaq-pill hover:border-rose-400 cursor-pointer"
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

        {/* Quick 1-click link for Teachers registered in «المؤلفون والأساتذة» */}
        {availableDirectoryGroups.teachersOnly.length > 0 && (
          <div className="riwaq-pill-soft rounded-2xl p-3 space-y-2 border border-[var(--gold)]/30">
            <div className="text-[11px] font-bold text-[var(--gold-dark)]">
              أساتذة مسجّلون في «المؤلفون والأساتذة» — اضغط لربط الأستاذ بهذا الكتاب فوراً (أو اختره مباشرةً من القائمة في الخطوة 2):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availableDirectoryGroups.teachersOnly.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  disabled={savingTeacher}
                  onClick={() => handleQuickLinkScholar(sc)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] hover:text-[var(--gold-dark)] inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>{sc.name}</span>
                  {sc.title && (
                    <span className="text-[10px] text-[var(--text-muted)]">
                      ({sc.title})
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Add Teacher Form */}
        <form onSubmit={handleAddTeacher} className="space-y-2.5 pt-1">
          {scholarsDirectory.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={pickedScholarId}
                onChange={(e) => {
                  const val = e.target.value;
                  setPickedScholarId(val);
                  if (val) {
                    const sc = scholarsDirectory.find(
                      (s) => String(s.id) === val
                    );
                    if (sc) {
                      setTeacherName(sc.name);
                      setTeacherTitle(sc.title ?? "");
                      if (sc.youtubeUrl) setTeacherPlaylist(sc.youtubeUrl);
                    }
                  }
                }}
                className="w-full sm:w-80 riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
              >
                <option value="">
                  — اختر أستاذاً من دليل الأعلام (أو اكتب اسماً جديداً أدناه) —
                </option>
                {availableDirectoryGroups.teachersOnly.length > 0 && (
                  <optgroup label="الأساتذة المسجّلون (تدريس)">
                    {availableDirectoryGroups.teachersOnly.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                        {sc.title ? ` — ${sc.title}` : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
                {availableDirectoryGroups.bothRole.length > 0 && (
                  <optgroup label="مؤلفون وأساتذة">
                    {availableDirectoryGroups.bothRole.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                        {sc.title ? ` — ${sc.title}` : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
                {availableDirectoryGroups.authorsOnly.length > 0 && (
                  <optgroup label="مؤلفون وأعلام آخرون">
                    {availableDirectoryGroups.authorsOnly.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                        {sc.title ? ` — ${sc.title}` : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <span className="text-[11px] text-[var(--text-muted)]">
                أي أستاذ جديد يُضاف هنا يُنشأ له ملف تلقائياً في قسم «المؤلفون والأساتذة»
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder="اسم الأستاذ (مثلاً: الشيخ باقر الإيرواني) *"
              className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
              required
            />
            <input
              type="text"
              value={teacherTitle}
              onChange={(e) => setTeacherTitle(e.target.value)}
              placeholder="الصفة / الحوزة (مثلاً: دروس النجف الأشرف)"
              className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            />
            <input
              type="url"
              value={teacherPlaylist}
              onChange={(e) => setTeacherPlaylist(e.target.value)}
              placeholder="رابط قائمة التشغيل (اختياري)"
              dir="ltr"
              className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            />
            <button
              type="submit"
              disabled={savingTeacher}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 disabled:opacity-50"
              style={{ backgroundColor: "var(--navy)" }}
            >
              <UserPlus className="w-4 h-4 text-[#E3C582]" />
              <span>{savingTeacher ? "جاري الإضافة..." : "إضافة أستاذ للكتاب"}</span>
            </button>
          </div>
        </form>
      </div>

      {/* ─── STEP 2: Add Video OR Split One Video Across Multiple Topics ─── */}
      <form
        onSubmit={handleSubmitVideos}
        className="riwaq-pill rounded-3xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-main)]">
            <Scissors className="w-4 h-4 text-[var(--gold)]" />
            <span>2. إضافة رابط فيديو (أو تقسيم فيديو واحد على عدة مواضيع)</span>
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
              فيديو لموضوع واحد
            </button>
            <button
              type="button"
              onClick={() => {
                setAddMode("split");
                if (rows.length < 2) {
                  setRows((prev) => [...prev, makeEmptyRow(prev[0]?.endText || "15:00")]);
                }
              }}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition inline-flex items-center gap-1 ${
                addMode === "split"
                  ? "bg-[var(--gold)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>تقسيم الفيديو لعدة مواضيع</span>
            </button>
          </div>
        </div>

        {teachers.length === 0 && scholarsDirectory.length === 0 ? (
          <div className="rounded-2xl p-4 text-xs text-[var(--text-muted)] bg-[var(--gold-soft)] border border-[var(--gold)]/30">
            أضف أستاذاً واحداً على الأقل في الخطوة (1) أعلاه لتتمكن من ربط الدروس المرئية به.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4 space-y-1">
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

              <div className="md:col-span-8 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                    رابط الفيديو (يوتيوب أو رابط MP4/WebM) أو رفع فيديو مباشر *
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={directVideoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadVideoFile(f, "direct-source");
                        e.target.value = "";
                      }}
                    />
                    <input
                      ref={attachMp4InputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadVideoFile(f, "download-attachment");
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingVideo}
                      onClick={() => directVideoInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="ارفع فيديو MP4/WebM مباشرةً على الموقع (يدعم التنزيل داخل التطبيق والهاتف)"
                    >
                      <Upload className="w-3 h-3" />
                      <span>رفع فيديو MP4 على الموقع</span>
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... أو ارفع فيديو MP4 مباشرة من الزر أعلاه"
                  className="w-full riwaq-pill-soft rounded-xl px-3 py-2.5 text-xs text-[var(--text-main)]"
                  required
                />

                {uploadingVideo && (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--gold-dark)]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>جاري رفع الفيديو على الموقع... {uploadVideoPct}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${uploadVideoPct}%`,
                          background:
                            "linear-gradient(90deg, #B89146 0%, #E8CC8C 100%)",
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Optional downloadable MP4 attachment for YouTube links */}
                {detectedPreview?.sourceType === "youtube" && !uploadingVideo && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 bg-[var(--gold-soft)]/50 border border-[var(--gold)]/25 text-[11px]">
                    {downloadFilePath ? (
                      <>
                        <span className="text-emerald-700 dark:text-emerald-300 font-semibold truncate">
                          ✓ مرفق للتحميل: {downloadFileName || "ملف MP4"}
                          {downloadFileSizeBytes
                            ? ` (${formatAudioFileSize(downloadFileSizeBytes)})`
                            : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDownloadFilePath(null);
                            setDownloadFileSizeBytes(null);
                            setDownloadFileName(null);
                          }}
                          className="text-rose-500 hover:underline cursor-pointer shrink-0"
                        >
                          إزالة المرفق
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="text-[var(--text-muted)]">
                          لتمكين تنزيل فيديو اليوتيوب داخل التطبيق والهاتف، يمكنك إرفاق نسخة MP4:
                        </span>
                        <button
                          type="button"
                          onClick={() => attachMp4InputRef.current?.click()}
                          className="px-2.5 py-1 rounded-lg font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Upload className="w-3 h-3" />
                          <span>إرفاق MP4 للتحميل (اختياري)</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Live Detected Source Preview */}
            {detectedPreview && (
              <div className="riwaq-pill-soft rounded-2xl p-3 flex items-center gap-3 border border-[var(--border-soft)]">
                {detectedPreview.youtubeId ? (
                  <img
                    src={getYouTubeThumbnail(detectedPreview.youtubeId)}
                    alt="YouTube preview"
                    className="w-24 h-14 object-cover rounded-xl shrink-0 border border-[var(--border-soft)]"
                  />
                ) : (
                  <div className="w-24 h-14 rounded-xl bg-[var(--navy)] flex items-center justify-center shrink-0">
                    <Video className="w-5 h-5 text-[#E3C582]" />
                  </div>
                )}
                <div className="min-w-0 space-y-0.5 text-xs">
                  <div className="font-bold text-[var(--text-main)]">
                    {detectedPreview.sourceType === "youtube"
                      ? `تم التعرف على فيديو يوتيوب (ID: ${detectedPreview.youtubeId})`
                      : "تم التعرف على رابط فيديو مباشر (MP4 / WebM / Stream)"}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    سيعمل الفيديو داخل «مشغّل رِواق المخصّص» مع شريط السرعة (0.5x–2x) والضغطتين (±10 ثوانٍ).
                  </div>
                </div>
              </div>
            )}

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
                        ? `الجزء / الموضوع #${idx + 1} داخل نفس الفيديو`
                        : "تفاصيل الدرس ونطاقه الزمني"}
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
                        عنوان الدرس / المقطع *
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
                        placeholder="لنهاية الفيديو"
                        className="w-full riwaq-pill rounded-xl px-2.5 py-2 text-xs font-mono text-[var(--text-main)]"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={r.notes}
                    onChange={(e) => updateRow(r.key, { notes: e.target.value })}
                    placeholder="ملاحظة قصيرة للطالب حول هذا المقطع (اختياري)"
                    className="w-full riwaq-pill rounded-xl px-2.5 py-1.5 text-xs text-[var(--text-main)]"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {addMode === "split" ? (
                <button
                  type="button"
                  onClick={addSplitRow}
                  className="px-4 py-2 rounded-xl text-xs font-semibold riwaq-pill-soft hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة موضوع آخر من نفس الفيديو</span>
                </button>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)]">
                  اترك «من» 00:00 و«إلى» فارغاً لتشغيل الفيديو كاملاً.
                </span>
              )}

              <button
                type="submit"
                disabled={savingVideos}
                className="px-5 py-2.5 rounded-2xl text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer hover:opacity-95 disabled:opacity-50 shadow-xs"
                style={{ backgroundColor: "var(--gold)" }}
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingVideos
                    ? "جاري الحفظ..."
                    : addMode === "split"
                    ? `حفظ جميع الأجزاء المقسّمة (${rows.length})`
                    : "حفظ الدرس المرئي"}
                </span>
              </button>
            </div>
          </>
        )}
      </form>

      {/* ─── Inline Live Preview with Riwaq Custom Player ─── */}
      {previewVideo && (
        <div className="rounded-3xl border border-[var(--gold)]/40 bg-[var(--gold-soft)]/40 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-[var(--gold-dark)] flex items-center gap-2">
              <Play className="w-4 h-4" />
              <span>معاينة حية بمشغّل رِواق: {previewVideo.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setPreviewVideo(null)}
              className="px-3 py-1 rounded-full text-xs riwaq-pill cursor-pointer inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق المعاينة</span>
            </button>
          </div>
          <div className="max-w-2xl">
            <RiwaqVideoPlayer
              video={previewVideo}
              teacherName={teacherMap.get(previewVideo.teacherId)?.name}
              teacherTitle={teacherMap.get(previewVideo.teacherId)?.title}
            />
          </div>
        </div>
      )}

      {/* ─── STEP 3: Saved Videos Directory ─── */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-[var(--text-main)]">
            3. الدروس المرئية المضافة ({filteredVideos.length})
          </div>
          {teachers.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterTeacherId("all")}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                  filterTeacherId === "all"
                    ? "bg-[var(--navy)] text-white"
                    : "riwaq-pill text-[var(--text-muted)]"
                }`}
              >
                كل الأساتذة ({videos.length})
              </button>
              {teachers.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => setFilterTeacherId(String(tr.id))}
                  className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                    filterTeacherId === String(tr.id)
                      ? "bg-[var(--navy)] text-white"
                      : "riwaq-pill text-[var(--text-muted)]"
                  }`}
                >
                  {tr.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredVideos.length === 0 ? (
          <div className="riwaq-pill-soft rounded-2xl p-6 text-center text-xs text-[var(--text-muted)]">
            لا توجد دروس مرئية مضافة لهذا الكتاب بعد.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredVideos.map((v) => {
              const tr = teacherMap.get(v.teacherId);
              const tp = v.topicId ? topicMap.get(v.topicId) : null;
              const ch = v.chapterId ? chapterMap.get(v.chapterId) : null;
              const isEditing = editingVideoId === v.id;

              return (
                <div
                  key={v.id}
                  className="riwaq-pill rounded-2xl p-3.5 space-y-2.5"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editVidTitle}
                          onChange={(e) => setEditVidTitle(e.target.value)}
                          placeholder="عنوان المقطع"
                          className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={editVidUrl}
                          onChange={(e) => setEditVidUrl(e.target.value)}
                          placeholder="رابط الفيديو"
                          className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                        <select
                          value={editVidTarget}
                          onChange={(e) => setEditVidTarget(e.target.value)}
                          className="md:col-span-6 riwaq-pill-soft rounded-xl px-3 py-2 text-xs"
                        >
                          {renderTargetOptions()}
                        </select>
                        <input
                          type="text"
                          dir="ltr"
                          value={editVidStart}
                          onChange={(e) => setEditVidStart(e.target.value)}
                          placeholder="من 00:00"
                          className="md:col-span-3 riwaq-pill-soft rounded-xl px-3 py-2 text-xs font-mono"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={editVidEnd}
                          onChange={(e) => setEditVidEnd(e.target.value)}
                          placeholder="إلى (اختياري)"
                          className="md:col-span-3 riwaq-pill-soft rounded-xl px-3 py-2 text-xs font-mono"
                        />
                      </div>
                      <input
                        type="text"
                        value={editVidNotes}
                        onChange={(e) => setEditVidNotes(e.target.value)}
                        placeholder="ملاحظة (اختياري)"
                        className="w-full riwaq-pill-soft rounded-xl px-3 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveVideoEdit(v)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>حفظ التعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingVideoId(null)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold riwaq-pill-soft cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--navy)] text-white">
                            {tr?.name ?? "أستاذ"}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-[var(--text-main)]">
                            {v.title}
                          </span>
                          {(v.startSeconds > 0 || v.endSeconds !== null) && (
                            <span
                              dir="ltr"
                              className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[var(--gold-soft)] text-[var(--gold-dark)] inline-flex items-center gap-1"
                            >
                              <Clock className="w-3 h-3" />
                              {formatSeconds(v.startSeconds)}
                              {v.endSeconds !== null
                                ? ` – ${formatSeconds(v.endSeconds)}`
                                : " →"}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-2">
                          <span>
                            {tp
                              ? `الموضوع: ${tp.title}`
                              : ch
                              ? `الفصل: ${ch.title}`
                              : "درس عام للكتاب"}
                          </span>
                          <span>•</span>
                          <span className="font-mono">
                            {v.sourceType === "youtube"
                              ? `YouTube (${v.youtubeId})`
                              : "فيديو مباشر"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewVideo(v)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer hover:opacity-95"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          <Play className="w-3.5 h-3.5 fill-white" />
                          <span>معاينة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditVideo(v)}
                          className="p-2 rounded-xl riwaq-pill-soft hover:border-[var(--gold)] cursor-pointer"
                          title="تعديل"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteVideo(v)}
                          className="p-2 rounded-xl riwaq-pill-soft hover:border-rose-400 cursor-pointer"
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
    </section>
  );
}
