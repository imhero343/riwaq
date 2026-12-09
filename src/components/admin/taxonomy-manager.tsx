"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, GitBranch, Globe, Plus, Save, Trash2 } from "lucide-react";
import type { ScienceTranslationMap } from "@/db/schema";
import { useI18n } from "@/components/i18n-provider";

interface TaxonomyRow {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  translations?: ScienceTranslationMap | null;
  sortOrder: number;
}

export function TaxonomyManager({
  initialSciences,
}: {
  initialSciences: TaxonomyRow[];
}) {
  const router = useRouter();
  const { isRtl, t } = useI18n();
  const arrow = isRtl ? "←" : "→";

  const [sciencesList, setSciencesList] = useState(initialSciences);
  const [scienceName, setScienceName] = useState("");
  const [scienceDesc, setScienceDesc] = useState("");
  const [faName, setFaName] = useState("");
  const [enName, setEnName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editFaName, setEditFaName] = useState("");
  const [editFaDesc, setEditFaDesc] = useState("");
  const [editEnName, setEditEnName] = useState("");
  const [editEnDesc, setEditEnDesc] = useState("");
  const [busy, setBusy] = useState(false);

  async function addScience(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const translations: ScienceTranslationMap = {
        fa: { name: faName.trim() || undefined },
        en: { name: enName.trim() || undefined },
      };
      const res = await fetch("/api/admin/sciences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: scienceName,
          description: scienceDesc || null,
          translations,
          sortOrder: sciencesList.length + 1,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSciencesList((prev) => [...prev, data.science]);
        setScienceName("");
        setScienceDesc("");
        setFaName("");
        setEnName("");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  function startEditTranslations(sc: TaxonomyRow) {
    if (editingId === sc.id) {
      setEditingId(null);
      return;
    }
    setEditingId(sc.id);
    setEditFaName(sc.translations?.fa?.name ?? "");
    setEditFaDesc(sc.translations?.fa?.description ?? "");
    setEditEnName(sc.translations?.en?.name ?? "");
    setEditEnDesc(sc.translations?.en?.description ?? "");
  }

  async function saveScienceTranslations(id: number) {
    setBusy(true);
    try {
      const translations: ScienceTranslationMap = {
        fa: {
          name: editFaName.trim() || undefined,
          description: editFaDesc.trim() || undefined,
        },
        en: {
          name: editEnName.trim() || undefined,
          description: editEnDesc.trim() || undefined,
        },
      };
      const res = await fetch(`/api/admin/sciences/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ translations }),
      });
      if (res.ok) {
        const data = await res.json();
        setSciencesList((prev) =>
          prev.map((s) => (s.id === id ? data.science : s))
        );
        setEditingId(null);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteScience(id: number, name: string) {
    if (!confirm(`حذف علم «${name}»؟`)) return;
    const res = await fetch(`/api/admin/sciences/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSciencesList((prev) => prev.filter((s) => s.id !== id));
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="riwaq-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <GitBranch className="w-5 h-5 text-[var(--gold)]" />
          <div className="text-xs text-[var(--text-muted)]">
            {t.home.adminCalloutDesc}
          </div>
        </div>
        <Link
          href="/admin/tree"
          className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
          style={{ backgroundColor: "var(--gold)" }}
        >
          {t.home.openTreeBuilder} {arrow}
        </Link>
      </div>

      <section className="riwaq-card p-6 space-y-5">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[var(--gold)]" />
          <h1 className="text-lg font-bold">
            {t.admin.navSciences} ({sciencesList.length})
          </h1>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {sciencesList.map((sc) => {
            const isEditing = editingId === sc.id;
            return (
              <div
                key={sc.id}
                className="riwaq-pill rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-sm">{sc.name}</div>
                    {(sc.translations?.fa?.name || sc.translations?.en?.name) && (
                      <div className="text-xs text-[var(--gold-dark)] mt-0.5 truncate">
                        {[sc.translations?.fa?.name, sc.translations?.en?.name]
                          .filter(Boolean)
                          .join(" • ")}
                      </div>
                    )}
                    {sc.description && (
                      <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                        {sc.description}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditTranslations(sc)}
                      title={t.admin.translationsTitle}
                      className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition ${
                        isEditing
                          ? "bg-[var(--gold)] text-white"
                          : "riwaq-pill-soft text-[var(--gold-dark)]"
                      }`}
                    >
                      <Globe className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteScience(sc.id, sc.name)}
                      className="w-8 h-8 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="space-y-2.5 pt-2.5 border-t border-[var(--border-soft)]">
                    <div className="grid grid-cols-1 gap-2" dir="rtl">
                      <input
                        value={editFaName}
                        onChange={(e) => setEditFaName(e.target.value)}
                        placeholder="نام علم به فارسی"
                        className="riwaq-pill-soft rounded-xl px-3 py-1.5 text-xs focus:outline-none"
                      />
                      <input
                        value={editFaDesc}
                        onChange={(e) => setEditFaDesc(e.target.value)}
                        placeholder="توضیح به فارسی"
                        className="riwaq-pill-soft rounded-xl px-3 py-1.5 text-xs focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2" dir="ltr">
                      <input
                        value={editEnName}
                        onChange={(e) => setEditEnName(e.target.value)}
                        placeholder="Discipline name in English"
                        className="riwaq-pill-soft rounded-xl px-3 py-1.5 text-xs focus:outline-none"
                      />
                      <input
                        value={editEnDesc}
                        onChange={(e) => setEditEnDesc(e.target.value)}
                        placeholder="Description in English"
                        className="riwaq-pill-soft rounded-xl px-3 py-1.5 text-xs focus:outline-none"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => saveScienceTranslations(sc.id)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                        style={{ backgroundColor: "var(--gold)" }}
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{t.common.saveChanges}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={addScience}
          className="riwaq-pill rounded-2xl p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              required
              value={scienceName}
              onChange={(e) => setScienceName(e.target.value)}
              placeholder="اسم العلم بالعربية (مثلاً: الأخلاق)..."
              className="sm:col-span-4 riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
            />
            <input
              value={scienceDesc}
              onChange={(e) => setScienceDesc(e.target.value)}
              placeholder="وصف مختصر (اختياري)"
              className="sm:col-span-6 riwaq-pill-soft rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="sm:col-span-2 rounded-xl py-2.5 text-xs font-semibold text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              style={{ backgroundColor: "var(--navy)" }}
            >
              <Plus className="w-4 h-4" />
              <span>{t.common.add}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={faName}
              onChange={(e) => setFaName(e.target.value)}
              placeholder="نام به فارسی (اختیاری)"
              dir="rtl"
              className="riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
            />
            <input
              value={enName}
              onChange={(e) => setEnName(e.target.value)}
              placeholder="English name (optional)"
              dir="ltr"
              className="riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
            />
          </div>
        </form>
      </section>
    </div>
  );
}
