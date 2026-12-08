"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, GitBranch, Plus, Trash2 } from "lucide-react";

interface TaxonomyRow {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
}

export function TaxonomyManager({
  initialSciences,
}: {
  initialSciences: TaxonomyRow[];
}) {
  const router = useRouter();
  const [sciencesList, setSciencesList] = useState(initialSciences);
  const [scienceName, setScienceName] = useState("");
  const [scienceDesc, setScienceDesc] = useState("");
  const [busy, setBusy] = useState(false);

  async function addScience(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/sciences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: scienceName,
          description: scienceDesc || null,
          sortOrder: sciencesList.length + 1,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSciencesList((prev) => [...prev, data.science]);
        setScienceName("");
        setScienceDesc("");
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
            لإدارة الحوزات والمستويات والمراحل والسنوات والفصول بشكل شجري كامل، استخدم{" "}
            <strong className="text-[var(--text-main)]">باني الشجرة الحوزوية</strong>.
          </div>
        </div>
        <Link
          href="/admin/tree"
          className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
          style={{ backgroundColor: "var(--gold)" }}
        >
          فتح باني الشجرة ←
        </Link>
      </div>

      <section className="riwaq-card p-6 space-y-5">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[var(--gold)]" />
          <h1 className="text-lg font-bold">العلوم والتخصصات ({sciencesList.length})</h1>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {sciencesList.map((sc) => (
            <div
              key={sc.id}
              className="riwaq-pill rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-bold text-sm">{sc.name}</div>
                {sc.description && (
                  <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {sc.description}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => deleteScience(sc.id, sc.name)}
                className="w-8 h-8 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={addScience}
          className="riwaq-pill rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-3"
        >
          <input
            required
            value={scienceName}
            onChange={(e) => setScienceName(e.target.value)}
            placeholder="اسم العلم الجديد (مثلاً: الأخلاق)..."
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
            <span>إضافة</span>
          </button>
        </form>
      </section>
    </div>
  );
}
