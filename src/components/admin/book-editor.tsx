"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileText,
  GitBranch,
  Globe,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type { BookTranslationMap } from "@/db/schema";
import { formatBytes, getSupplementLabel, SUPPLEMENT_TYPE_META } from "@/lib/arabic";
import { getFileUrl } from "@/lib/files";
import type { FlattenedSelectOption } from "@/lib/tree";
import { useI18n } from "@/components/i18n-provider";

interface OptionItem {
  id: number;
  name: string;
}

interface VolumeRecord {
  id: number;
  volumeNumber: number;
  title: string;
  pdfPath: string | null;
  pdfSizeBytes: number | null;
  pageCount: number | null;
  telegramUrl: string | null;
}

interface SupplementRecord {
  id: number;
  title: string;
  type: string;
  description: string | null;
  filePath: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  telegramUrl: string | null;
}

export interface BookEditorInitial {
  id: number;
  slug: string;
  title: string;
  subtitle: string | null;
  author: string;
  investigator: string | null;
  description: string | null;
  coverPath: string | null;
  scienceId: number | null;
  nodeIds: number[];
  telegramUrl: string | null;
  translations?: BookTranslationMap | null;
  isPublished: boolean;
  isFeatured: boolean;
  volumes: VolumeRecord[];
  supplements: SupplementRecord[];
}

function uploadFileWithProgress(
  file: File,
  category: "books" | "covers" | "supplements",
  onProgress: (pct: number) => void
): Promise<{
  relativePath: string;
  sizeBytes: number;
  mimeType: string;
  url: string;
}> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(json);
        else reject(new Error(json.error || "فشل رفع الملف"));
      } catch {
        reject(new Error("استجابة غير متوقعة من السيرفر"));
      }
    };
    xhr.onerror = () => reject(new Error("تعذر الاتصال بالسيرفر أثناء الرفع"));

    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", category);
    xhr.send(fd);
  });
}

export function BookEditor({
  book,
  treeOptions,
  sciences,
}: {
  book?: BookEditorInitial;
  treeOptions: FlattenedSelectOption[];
  sciences: OptionItem[];
}) {
  const router = useRouter();
  const { t } = useI18n();
  const isEditing = Boolean(book);

  const [title, setTitle] = useState(book?.title ?? "");
  const [subtitle, setSubtitle] = useState(book?.subtitle ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [investigator, setInvestigator] = useState(book?.investigator ?? "");
  const [description, setDescription] = useState(book?.description ?? "");
  const [showTranslations, setShowTranslations] = useState(false);
  const [faTitle, setFaTitle] = useState(book?.translations?.fa?.title ?? "");
  const [faAuthor, setFaAuthor] = useState(book?.translations?.fa?.author ?? "");
  const [faDescription, setFaDescription] = useState(book?.translations?.fa?.description ?? "");
  const [enTitle, setEnTitle] = useState(book?.translations?.en?.title ?? "");
  const [enAuthor, setEnAuthor] = useState(book?.translations?.en?.author ?? "");
  const [enDescription, setEnDescription] = useState(book?.translations?.en?.description ?? "");
  const [scienceId, setScienceId] = useState<string>(book?.scienceId ? String(book.scienceId) : "");
  const [selectedNodeIds, setSelectedNodeIds] = useState<number[]>(book?.nodeIds ?? []);
  const [telegramUrl, setTelegramUrl] = useState(book?.telegramUrl ?? "");
  const [coverPath, setCoverPath] = useState<string | null>(book?.coverPath ?? null);
  const [isPublished, setIsPublished] = useState(book?.isPublished ?? true);
  const [isFeatured, setIsFeatured] = useState(book?.isFeatured ?? false);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [coverProgress, setCoverProgress] = useState<number | null>(null);

  const [volumes, setVolumes] = useState<VolumeRecord[]>(book?.volumes ?? []);
  const [volNum, setVolNum] = useState(String((book?.volumes.length ?? 0) + 1));
  const [volTitle, setVolTitle] = useState("");
  const [volPages, setVolPages] = useState("");
  const [volTelegram, setVolTelegram] = useState("");
  const [volFile, setVolFile] = useState<File | null>(null);
  const [volProgress, setVolProgress] = useState<number | null>(null);
  const [addingVol, setAddingVol] = useState(false);

  const [supplements, setSupplements] = useState<SupplementRecord[]>(
    book?.supplements ?? []
  );
  const [supTitle, setSupTitle] = useState("");
  const [supType, setSupType] = useState("tree");
  const [supDesc, setSupDesc] = useState("");
  const [supTelegram, setSupTelegram] = useState("");
  const [supFile, setSupFile] = useState<File | null>(null);
  const [supProgress, setSupProgress] = useState<number | null>(null);
  const [addingSup, setAddingSup] = useState(false);

  function toggleNode(nodeId: number) {
    setSelectedNodeIds((prev) =>
      prev.includes(nodeId) ? prev.filter((id) => id !== nodeId) : [...prev, nodeId]
    );
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setCoverProgress(0);
    try {
      const uploaded = await uploadFileWithProgress(file, "covers", setCoverProgress);
      setCoverPath(uploaded.relativePath);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل رفع الغلاف");
    } finally {
      setCoverProgress(null);
    }
  }

  async function handleSaveBook(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const nextTranslations: BookTranslationMap = {
        ...(book?.translations ?? {}),
        fa: {
          ...(book?.translations?.fa ?? {}),
          title: faTitle.trim() || undefined,
          author: faAuthor.trim() || undefined,
          description: faDescription.trim() || undefined,
        },
        en: {
          ...(book?.translations?.en ?? {}),
          title: enTitle.trim() || undefined,
          author: enAuthor.trim() || undefined,
          description: enDescription.trim() || undefined,
        },
      };

      const payload = {
        title,
        subtitle: subtitle || null,
        author,
        investigator: investigator || null,
        description: description || null,
        coverPath,
        scienceId: scienceId ? Number(scienceId) : null,
        nodeIds: selectedNodeIds,
        telegramUrl: telegramUrl || null,
        translations: nextTranslations,
        isPublished,
        isFeatured,
      };

      const res = await fetch(
        isEditing ? `/api/admin/books/${book!.id}` : "/api/admin/books",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "تعذر حفظ بيانات الكتاب");
        return;
      }

      if (!isEditing) {
        router.push(`/admin/books/${data.book.id}`);
        router.refresh();
      } else {
        setStatusMsg("تم حفظ بيانات الكتاب ومواقعه في الشجرة بنجاح");
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleAddVolume(e: React.FormEvent) {
    e.preventDefault();
    if (!book) return;
    setAddingVol(true);
    setErrorMsg(null);
    try {
      let pdfPath: string | null = null;
      let pdfSizeBytes: number | null = null;

      if (volFile) {
        setVolProgress(0);
        const uploaded = await uploadFileWithProgress(volFile, "books", setVolProgress);
        pdfPath = uploaded.relativePath;
        pdfSizeBytes = uploaded.sizeBytes;
      }

      const res = await fetch(`/api/admin/books/${book.id}/volumes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volumeNumber: Number(volNum) || 1,
          title: volTitle || `الجزء ${volNum}`,
          pdfPath,
          pdfSizeBytes,
          pageCount: volPages ? Number(volPages) : null,
          telegramUrl: volTelegram || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "تعذر إضافة الجزء");
        return;
      }

      setVolumes((prev) => [...prev, data.volume]);
      setVolNum(String(volumes.length + 2));
      setVolTitle("");
      setVolPages("");
      setVolTelegram("");
      setVolFile(null);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطأ أثناء رفع الجزء");
    } finally {
      setVolProgress(null);
      setAddingVol(false);
    }
  }

  async function handleDeleteVolume(volId: number) {
    if (!confirm("حذف هذا الجزء وملف الـ PDF الخاص به؟")) return;
    const res = await fetch(`/api/admin/volumes/${volId}`, { method: "DELETE" });
    if (res.ok) {
      setVolumes((prev) => prev.filter((v) => v.id !== volId));
      router.refresh();
    }
  }

  async function handleAddSupplement(e: React.FormEvent) {
    e.preventDefault();
    if (!book) return;
    setAddingSup(true);
    setErrorMsg(null);
    try {
      let filePath: string | null = null;
      let fileSizeBytes: number | null = null;
      let mimeType: string | null = null;

      if (supFile) {
        setSupProgress(0);
        const uploaded = await uploadFileWithProgress(
          supFile,
          "supplements",
          setSupProgress
        );
        filePath = uploaded.relativePath;
        fileSizeBytes = uploaded.sizeBytes;
        mimeType = uploaded.mimeType;
      }

      const res = await fetch(`/api/admin/books/${book.id}/supplements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: supTitle,
          type: supType,
          description: supDesc || null,
          filePath,
          fileSizeBytes,
          mimeType,
          telegramUrl: supTelegram || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "تعذر إضافة الملحق");
        return;
      }

      setSupplements((prev) => [...prev, data.supplement]);
      setSupTitle("");
      setSupDesc("");
      setSupTelegram("");
      setSupFile(null);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطأ أثناء رفع الملحق");
    } finally {
      setSupProgress(null);
      setAddingSup(false);
    }
  }

  async function handleDeleteSupplement(supId: number) {
    if (!confirm("حذف هذا الملحق وملفه؟")) return;
    const res = await fetch(`/api/admin/supplements/${supId}`, { method: "DELETE" });
    if (res.ok) {
      setSupplements((prev) => prev.filter((s) => s.id !== supId));
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/admin/books"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gold-dark)] hover:underline"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>العودة إلى قائمة الكتب</span>
        </Link>
        {book && (
          <Link
            href={`/books/${book.slug}`}
            target="_blank"
            className="text-xs font-semibold text-[var(--gold-dark)] hover:underline"
          >
            معاينة صفحة الكتاب ↗
          </Link>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-2xl px-4 py-3 text-xs font-medium bg-red-500/10 text-red-600 border border-red-500/20">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-2xl px-4 py-3 text-xs font-medium bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      <form onSubmit={handleSaveBook} className="riwaq-card p-6 space-y-5">
        <h1 className="text-xl font-bold text-[var(--text-main)]">
          {isEditing ? `تعديل الكتاب: ${book!.title}` : "إضافة كتاب منهجي جديد"}
        </h1>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold block">عنوان الكتاب *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: دروس في علم الأصول — الحلقة الأولى"
              className="w-full riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold block">المؤلف *</label>
            <input
              required
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="مثال: الشهيد السيد محمد باقر الصدر"
              className="w-full riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold block">العلم والتخصص</label>
            <select
              value={scienceId}
              onChange={(e) => setScienceId(e.target.value)}
              className="w-full riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
            >
              <option value="">— اختر العلم —</option>
              {sciences.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold block">المحقق / الناشر (اختياري)</label>
            <input
              value={investigator}
              onChange={(e) => setInvestigator(e.target.value)}
              placeholder="مثال: مؤسسة النشر الإسلامي"
              className="w-full riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold block">
              رابط قناة/ملف تليكرام العام (اختياري)
            </label>
            <input
              value={telegramUrl}
              onChange={(e) => setTelegramUrl(e.target.value)}
              placeholder="https://t.me/..."
              dir="ltr"
              className="w-full riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold block">عنوان فرعي (اختياري)</label>
          <input
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            className="w-full riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold block">نبذة تعريفية عن الكتاب</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
          />
        </div>

        {/* Optional Persian & English Translations */}
        <div className="riwaq-pill rounded-2xl p-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowTranslations((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-xs font-bold cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-[var(--gold-dark)]">
              <Globe className="w-4 h-4" />
              <span>{t.admin.translationsTitle}</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] transition-transform ${
                showTranslations ? "rotate-180" : ""
              }`}
            />
          </button>

          {showTranslations && (
            <div className="space-y-4 pt-2 border-t border-[var(--border-soft)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.admin.translationsHint}
              </p>

              <div className="space-y-2.5" dir="rtl">
                <div className="text-xs font-bold text-[var(--gold-dark)]">
                  {t.admin.persianSection}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={faTitle}
                    onChange={(e) => setFaTitle(e.target.value)}
                    placeholder="عنوان کتاب به فارسی"
                    className="riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                  />
                  <input
                    value={faAuthor}
                    onChange={(e) => setFaAuthor(e.target.value)}
                    placeholder="نام مؤلف به فارسی"
                    className="riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={faDescription}
                  onChange={(e) => setFaDescription(e.target.value)}
                  placeholder="معرفی کوتاه کتاب به فارسی"
                  className="w-full riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                />
              </div>

              <div className="space-y-2.5" dir="ltr">
                <div className="text-xs font-bold text-[var(--gold-dark)]">
                  {t.admin.englishSection}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={enTitle}
                    onChange={(e) => setEnTitle(e.target.value)}
                    placeholder="Book title in English"
                    className="riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                  />
                  <input
                    value={enAuthor}
                    onChange={(e) => setEnAuthor(e.target.value)}
                    placeholder="Author name in English"
                    className="riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={enDescription}
                  onChange={(e) => setEnDescription(e.target.value)}
                  placeholder="Short book description in English"
                  className="w-full riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Multi-select Tree Node Picker */}
        <div className="riwaq-pill rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <GitBranch className="w-4 h-4 text-[var(--gold)]" />
              <span>مواقع الكتاب في الشجرة الحوزوية (يمكن اختيار أكثر من مرحلة أو حوزة)</span>
            </div>
            <Link
              href="/admin/tree"
              className="text-xs font-semibold text-[var(--gold-dark)] hover:underline"
            >
              تعديل الشجرة ←
            </Link>
          </div>

          {treeOptions.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)]">
              الشجرة فارغة حالياً — أنشئ المراحل أولاً من{" "}
              <Link href="/admin/tree" className="text-[var(--gold-dark)] underline">
                باني الشجرة
              </Link>
              .
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
              {treeOptions.map((opt) => {
                const checked = selectedNodeIds.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    style={{ paddingRight: `${opt.depth * 18 + 10}px` }}
                    className={`flex items-center gap-2.5 py-1.5 px-2.5 rounded-xl text-xs cursor-pointer transition ${
                      checked
                        ? "bg-[var(--gold)]/15 font-semibold text-[var(--text-main)]"
                        : "hover:bg-black/5 text-[var(--text-muted)]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleNode(opt.id)}
                      className="accent-[#B5A073] w-4 h-4 shrink-0"
                    />
                    <span className="truncate">{opt.name}</span>
                    <span className="px-2 py-0.5 rounded-full riwaq-pill-soft text-xs shrink-0">
                      {opt.nodeType}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Cover Upload */}
        <div className="riwaq-pill rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {coverPath ? (
              <img
                src={getFileUrl(coverPath) ?? ""}
                alt="غلاف الكتاب"
                className="w-12 h-16 rounded-xl object-cover border border-[var(--border-soft)]"
              />
            ) : (
              <div className="w-12 h-16 rounded-xl riwaq-pill-soft flex items-center justify-center text-[var(--gold)]">
                <ImageIcon className="w-5 h-5" />
              </div>
            )}
            <div>
              <div className="text-xs font-bold">غلاف الكتاب (اختياري)</div>
              <div className="text-xs text-[var(--text-muted)]">PNG أو JPG أو WebP</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer inline-flex items-center gap-1.5"
              style={{ backgroundColor: "var(--navy)" }}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {coverProgress !== null ? `جاري الرفع ${coverProgress}%` : "رفع صورة الغلاف"}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleCoverUpload}
                className="hidden"
              />
            </label>
            {coverPath && (
              <button
                type="button"
                onClick={() => setCoverPath(null)}
                className="px-3 py-2 rounded-xl text-xs bg-red-500/10 text-red-600 cursor-pointer"
              >
                إزالة
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="flex items-center gap-5 text-xs font-medium">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="accent-[#B5A073] w-4 h-4"
              />
              <span>منشور للطلبة</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="accent-[#B5A073] w-4 h-4"
              />
              <span>عرض في «مقررات مختارة» بالرئيسية</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-2xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 hover:opacity-95"
            style={{ backgroundColor: "var(--gold)" }}
          >
            {saving
              ? "جاري الحفظ..."
              : isEditing
              ? "حفظ التعديلات"
              : "إنشاء الكتاب والمتابعة لرفع الملفات"}
          </button>
        </div>
      </form>

      {isEditing && book && (
        <>
          <section className="riwaq-card p-6 space-y-5">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-[var(--gold)]" />
              <h2 className="text-lg font-bold">
                أجزاء الكتاب وملفات PDF ({volumes.length})
              </h2>
            </div>

            {volumes.length > 0 && (
              <div className="space-y-2.5">
                {volumes.map((v) => (
                  <div
                    key={v.id}
                    className="riwaq-pill rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm">
                        ج{v.volumeNumber} — {v.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5 flex flex-wrap gap-3">
                        <span>
                          {v.pdfPath
                            ? `ملف PDF مرفوع (${formatBytes(v.pdfSizeBytes)})`
                            : "بدون ملف PDF"}
                        </span>
                        {v.pageCount && <span>• {v.pageCount} صفحة</span>}
                        {v.telegramUrl && <span>• مرتبط بتليكرام</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {v.pdfPath && (
                        <a
                          href={getFileUrl(v.pdfPath) ?? "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl text-xs font-medium riwaq-pill-soft text-[var(--gold-dark)]"
                        >
                          معاينة PDF
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteVolume(v.id)}
                        className="w-8 h-8 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleAddVolume}
              className="riwaq-pill rounded-2xl p-4 space-y-3"
            >
              <div className="text-xs font-bold text-[var(--gold-dark)]">
                إضافة جزء جديد ورفع ملف PDF مباشر إلى السيرفر
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="number"
                  min={1}
                  value={volNum}
                  onChange={(e) => setVolNum(e.target.value)}
                  placeholder="رقم الجزء"
                  className="riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
                <input
                  required
                  value={volTitle}
                  onChange={(e) => setVolTitle(e.target.value)}
                  placeholder="عنوان الجزء (مثلاً: الجزء الأول)"
                  className="sm:col-span-2 riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  value={volPages}
                  onChange={(e) => setVolPages(e.target.value)}
                  placeholder="عدد الصفحات (اختياري)"
                  className="riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
                <input
                  value={volTelegram}
                  onChange={(e) => setVolTelegram(e.target.value)}
                  placeholder="رابط تليكرام لهذا الجزء (اختياري)"
                  dir="ltr"
                  className="sm:col-span-2 riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="px-4 py-2 rounded-xl text-xs font-semibold riwaq-pill-soft cursor-pointer inline-flex items-center gap-2 hover:border-[var(--gold)]">
                  <Upload className="w-4 h-4 text-[var(--gold)]" />
                  <span>
                    {volFile
                      ? `${volFile.name} (${formatBytes(volFile.size)})`
                      : "اختر ملف PDF من جهازك"}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => setVolFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={addingVol}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                  style={{ backgroundColor: "var(--gold)" }}
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {volProgress !== null
                      ? `جاري الرفع ${volProgress}%...`
                      : addingVol
                      ? "جاري الحفظ..."
                      : "إضافة الجزء"}
                  </span>
                </button>
              </div>

              {volProgress !== null && (
                <div className="w-full h-2 rounded-full bg-black/10 overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${volProgress}%`, backgroundColor: "var(--gold)" }}
                  />
                </div>
              )}
            </form>
          </section>

          <section className="riwaq-card p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[var(--gold)]" />
              <h2 className="text-lg font-bold">
                التشجيرات والملخصات والحواشي ({supplements.length})
              </h2>
            </div>

            {supplements.length > 0 && (
              <div className="space-y-2.5">
                {supplements.map((s) => (
                  <div
                    key={s.id}
                    className="riwaq-pill rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs text-white"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          {getSupplementLabel(s.type)}
                        </span>
                        <span className="font-bold text-sm">{s.title}</span>
                      </div>
                      {s.description && (
                        <div className="text-xs text-[var(--text-muted)] mt-1">
                          {s.description}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSupplement(s.id)}
                      className="w-8 h-8 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleAddSupplement}
              className="riwaq-pill rounded-2xl p-4 space-y-3"
            >
              <div className="text-xs font-bold text-[var(--gold-dark)]">
                إرفاق تشجير أو ملخص أو حاشية (صورة أو PDF)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  value={supTitle}
                  onChange={(e) => setSupTitle(e.target.value)}
                  placeholder="عنوان الملحق (مثلاً: تشجير مباحث الألفاظ)"
                  className="sm:col-span-2 riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
                <select
                  value={supType}
                  onChange={(e) => setSupType(e.target.value)}
                  className="riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                >
                  {Object.entries(SUPPLEMENT_TYPE_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
                <input
                  value={supDesc}
                  onChange={(e) => setSupDesc(e.target.value)}
                  placeholder="وصف مختصر (اختياري)"
                  className="sm:col-span-2 riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
                <input
                  value={supTelegram}
                  onChange={(e) => setSupTelegram(e.target.value)}
                  placeholder="رابط تليكرام (اختياري)"
                  dir="ltr"
                  className="riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="px-4 py-2 rounded-xl text-xs font-semibold riwaq-pill-soft cursor-pointer inline-flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[var(--gold)]" />
                  <span>
                    {supFile
                      ? `${supFile.name} (${formatBytes(supFile.size)})`
                      : "اختر ملفاً (PDF أو صورة تشجير)"}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={(e) => setSupFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={addingSup}
                  className="px-5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                  style={{ backgroundColor: "var(--navy)" }}
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {supProgress !== null
                      ? `جاري الرفع ${supProgress}%...`
                      : addingSup
                      ? "جاري الحفظ..."
                      : "إضافة الملحق"}
                  </span>
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
