"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  ExternalLink,
  GraduationCap,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from "lucide-react";
import { normalizeArabic } from "@/lib/arabic";
import { getFileUrl } from "@/lib/files";
import {
  SCHOLAR_ROLE_LABELS,
  type ScholarCardView,
  type ScholarRole,
} from "@/lib/scholars";

export function ScholarsManager({
  initialScholars,
}: {
  initialScholars: ScholarCardView[];
}) {
  const [list, setList] = useState<ScholarCardView[]>(initialScholars);
  const [roleFilter, setRoleFilter] = useState<"all" | ScholarRole>("all");
  const [query, setQuery] = useState("");

  // Create / Edit Form State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<ScholarRole>("teacher");
  const [title, setTitle] = useState("");
  const [hawza, setHawza] = useState("");
  const [era, setEra] = useState("");
  const [bio, setBio] = useState("");
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const normQ = normalizeArabic(query);
    return list.filter((s) => {
      if (roleFilter !== "all" && s.role !== roleFilter) return false;
      if (normQ) {
        const hay = normalizeArabic(`${s.name} ${s.title ?? ""} ${s.hawza ?? ""}`);
        if (!hay.includes(normQ)) return false;
      }
      return true;
    });
  }, [list, roleFilter, query]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setRole("teacher");
    setTitle("");
    setHawza("");
    setEra("");
    setBio("");
    setAvatarPath(null);
    setYoutubeUrl("");
    setWebsiteUrl("");
    setIsFeatured(false);
  }

  function startEdit(s: ScholarCardView) {
    setEditingId(s.id);
    setName(s.name);
    setRole(s.role);
    setTitle(s.title ?? "");
    setHawza(s.hawza ?? "");
    setEra(s.era ?? "");
    setBio(s.bio ?? "");
    setAvatarPath(s.avatarPath ?? null);
    setYoutubeUrl(s.youtubeUrl ?? "");
    setWebsiteUrl(s.websiteUrl ?? "");
    setIsFeatured(s.isFeatured);
    setStatusMsg(null);
    setErrorMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleAvatarUpload(file: File) {
    setUploadingAvatar(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", "covers");
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل رفع الصورة");
      setAvatarPath(json.relativePath);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل رفع الصورة");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg("يرجى إدخال الاسم.");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = {
        name: name.trim(),
        role,
        title: title.trim() || null,
        hawza: hawza.trim() || null,
        era: era.trim() || null,
        bio: bio.trim() || null,
        avatarPath: avatarPath || null,
        youtubeUrl: youtubeUrl.trim() || null,
        websiteUrl: websiteUrl.trim() || null,
        isFeatured,
      };

      const url = editingId
        ? `/api/admin/scholars/${editingId}`
        : "/api/admin/scholars";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل الحفظ");

      const saved = json.scholar;
      if (editingId) {
        setList((prev) =>
          prev.map((item) =>
            item.id === editingId
              ? {
                  ...item,
                  ...saved,
                  role: saved.role as ScholarRole,
                }
              : item
          )
        );
        setStatusMsg(`تم تحديث ملف «${saved.name}» بنجاح.`);
      } else {
        const newCard: ScholarCardView = {
          ...saved,
          role: saved.role as ScholarRole,
          authoredBooksCount: 0,
          taughtBooksCount: 0,
          videosCount: 0,
        };
        setList((prev) => [newCard, ...prev]);
        setStatusMsg(`تمت إضافة «${saved.name}» إلى دليل المؤلفين والأساتذة.`);
      }
      resetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ أثناء الحفظ");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s: ScholarCardView) {
    const ok = window.confirm(
      `هل تريد حذف ملف «${s.name}» من دليل المؤلفين والأساتذة؟ (لن تُحذف الكتب نفسها، بل يُفك ارتباطها بهذا الملف فقط)`
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/admin/scholars/${s.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("فشل الحذف");
      setList((prev) => prev.filter((item) => item.id !== s.id));
      if (editingId === s.id) resetForm();
      setStatusMsg(`تم حذف «${s.name}».`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل الحذف");
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="riwaq-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-main)] flex items-center gap-2">
            <Users className="w-5 h-5 text-[var(--gold)]" />
            <span>إدارة المؤلفين والأساتذة</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            أضف وعدّل السير العلمية للمؤلفين وأساتذة التدريس المرئي، وقم بتمييز الأعلام لعرضهم في الرئيسية.
          </p>
        </div>
        <Link
          href="/scholars"
          target="_blank"
          className="px-4 py-2 rounded-2xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1.5"
        >
          <span>معاينة القسم في الموقع</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Feedback Alerts */}
      {statusMsg && (
        <div className="rounded-2xl px-4 py-3 text-xs font-semibold bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{statusMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="cursor-pointer"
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
            className="cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="riwaq-card p-5 space-y-4 border border-[var(--border-soft)]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
            {editingId ? (
              <>
                <Edit3 className="w-4 h-4 text-[var(--gold)]" />
                <span>تعديل ملف: {name}</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 text-[var(--gold)]" />
                <span>إضافة مؤلف أو أستاذ جديد</span>
              </>
            )}
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1 rounded-xl text-xs riwaq-pill cursor-pointer"
            >
              إلغاء التعديل
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              الاسم الكامل *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً: سماحة الشيخ باقر الإيرواني"
              className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
              required
            />
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              الصفة في المنصة *
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as ScholarRole)}
              className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            >
              <option value="teacher">أستاذ مدرّس</option>
              <option value="author">مؤلف</option>
              <option value="both">مؤلف وأستاذ معاً</option>
            </select>
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              اللقب العلمي / الوصف المختصر
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="أستاذ السطوح العليا والبحث الخارج"
              className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            />
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              الحوزة / المدينة
            </label>
            <input
              type="text"
              value={hawza}
              onChange={(e) => setHawza(e.target.value)}
              placeholder="النجف الأشرف / قم المقدسة"
              className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            />
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              العصر / سنوات الحياة
            </label>
            <input
              type="text"
              value={era}
              onChange={(e) => setEra(e.target.value)}
              placeholder="معاصر أو 1353 – 1400 هـ"
              className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            />
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              صورة شخصية (اختياري)
            </label>
            <div className="flex items-center gap-2">
              <label className="flex-1 riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-muted)] cursor-pointer hover:border-[var(--gold)] inline-flex items-center gap-1.5 truncate">
                <Upload className="w-3.5 h-3.5 text-[var(--gold)] shrink-0" />
                <span className="truncate">
                  {uploadingAvatar
                    ? "جاري الرفع..."
                    : avatarPath
                    ? "تم اختيار صورة"
                    : "رفع صورة..."}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAvatarUpload(f);
                  }}
                />
              </label>
              {avatarPath && (
                <button
                  type="button"
                  onClick={() => setAvatarPath(null)}
                  className="p-2 rounded-xl riwaq-pill-soft text-rose-500 cursor-pointer"
                  title="إزالة الصورة"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-6 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              رابط قناة اليوتيوب (اختياري)
            </label>
            <input
              type="url"
              dir="ltr"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/@..."
              className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            />
          </div>

          <div className="md:col-span-6 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              الموقع أو قناة التليكرام (اختياري)
            </label>
            <input
              type="url"
              dir="ltr"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://t.me/..."
              className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            />
          </div>

          <div className="md:col-span-12 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--text-muted)]">
              السيرة العلمية المختصرة
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="نبذة موجزة عن المسيرة العلمية ومؤلفات أو دروس الأستاذ..."
              className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs text-[var(--text-main)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-main)] cursor-pointer">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="accent-[var(--gold)] w-4 h-4 rounded"
            />
            <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
            <span>تمييز وإظهار في الصفحة الرئيسية</span>
          </label>

          <button
            type="submit"
            disabled={saving || uploadingAvatar}
            className="px-5 py-2.5 rounded-2xl text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer hover:opacity-95 disabled:opacity-50"
            style={{ backgroundColor: "var(--gold)" }}
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? "جاري الحفظ..."
                : editingId
                ? "حفظ التعديلات"
                : "إضافة إلى الدليل"}
            </span>
          </button>
        </div>
      </form>

      {/* Scholars List */}
      <div className="riwaq-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { k: "all", label: `الكل (${list.length})` },
                {
                  k: "author",
                  label: `مؤلفون (${list.filter((s) => s.role === "author").length})`,
                },
                {
                  k: "teacher",
                  label: `أساتذة (${list.filter((s) => s.role === "teacher").length})`,
                },
                {
                  k: "both",
                  label: `مؤلف وأستاذ (${list.filter((s) => s.role === "both").length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.k}
                type="button"
                onClick={() => setRoleFilter(tab.k)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                  roleFilter === tab.k
                    ? "bg-[var(--navy)] text-white"
                    : "riwaq-pill-soft text-[var(--text-muted)] hover:border-[var(--gold)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--gold)] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث في القائمة..."
              className="w-full riwaq-pill-soft rounded-xl ps-8 pe-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="space-y-2">
          {filtered.map((s) => {
            const avatarUrl = getFileUrl(s.avatarPath);
            return (
              <div
                key={s.id}
                className="riwaq-pill rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={s.name}
                      className="w-11 h-11 rounded-xl object-cover border border-[var(--border-soft)] shrink-0"
                    />
                  ) : (
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-[#F0D9A3] font-bold text-sm"
                      style={{ backgroundColor: "var(--navy)" }}
                    >
                      {s.name.slice(0, 1)}
                    </div>
                  )}

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-[var(--text-main)]">
                        {s.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--gold-soft)] text-[var(--gold-dark)]">
                        {SCHOLAR_ROLE_LABELS[s.role]}
                      </span>
                      {s.isFeatured && (
                        <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-2">
                      {s.hawza && <span>{s.hawza}</span>}
                      {s.era && <span>• {s.era}</span>}
                      <span className="inline-flex items-center gap-1 text-[var(--gold-dark)]">
                        <BookOpen className="w-3 h-3" />
                        {s.authoredBooksCount} مؤلَّف
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <GraduationCap className="w-3 h-3 text-[var(--gold)]" />
                        {s.taughtBooksCount} كتاب تدريس
                      </span>
                      {s.videosCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                          <Video className="w-3 h-3" />
                          {s.videosCount} فيديو
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Link
                    href={`/scholars/${s.slug}`}
                    target="_blank"
                    className="p-2 rounded-xl riwaq-pill-soft hover:border-[var(--gold)]"
                    title="فتح الصفحة العامة"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--gold)]" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => startEdit(s)}
                    className="p-2 rounded-xl riwaq-pill-soft hover:border-[var(--gold)] cursor-pointer"
                    title="تعديل"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(s)}
                    className="p-2 rounded-xl riwaq-pill-soft hover:border-rose-400 cursor-pointer"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
