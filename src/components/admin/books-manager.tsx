"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, FileText, Pencil, Plus, Search, Trash2 } from "lucide-react";

interface AdminBookRow {
  id: number;
  slug: string;
  title: string;
  author: string;
  isPublished: boolean;
  isFeatured: boolean;
  science: { name: string } | null;
  nodeLabels: string[];
  volumes: Array<{ id: number; pdfPath: string | null }>;
  supplements: Array<{ id: number }>;
}

export function BooksManager({ initialBooks }: { initialBooks: AdminBookRow[] }) {
  const router = useRouter();
  const [books, setBooks] = useState(initialBooks);
  const [filter, setFilter] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const filtered = books.filter((b) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      (b.science?.name.toLowerCase().includes(q) ?? false) ||
      b.nodeLabels.some((lbl) => lbl.toLowerCase().includes(q))
    );
  });

  async function handleDelete(id: number, title: string) {
    if (!confirm(`هل أنت متأكد من حذف كتاب «${title}» وجميع ملفاته المرتبطة؟`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/books/${id}`, { method: "DELETE" });
      if (res.ok) {
        setBooks((prev) => prev.filter((b) => b.id !== id));
        router.refresh();
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="riwaq-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-main)]">
            إدارة الكتب والملفات ({books.length})
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            أضف كتباً جديدة أو عدّل أي كتاب لرفع أجزاء PDF والتشجيرات وتحديد موقعه في الشجرة.
          </p>
        </div>
        <Link
          href="/admin/books/new"
          className="px-4 py-2.5 rounded-2xl text-sm font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
          style={{ backgroundColor: "var(--gold)" }}
        >
          <Plus className="w-4 h-4" />
          <span>إضافة كتاب جديد</span>
        </Link>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[var(--gold)] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="تصفية الكتب بالعنوان أو المؤلف أو العلم أو المرحلة..."
          className="w-full min-w-0 riwaq-pill rounded-2xl ps-11 pe-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
        />
      </div>

      <div className="riwaq-card p-4 space-y-2.5">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            لا توجد كتب مطابقة للتصفية الحالية.
          </div>
        ) : (
          filtered.map((book) => {
            const pdfs = book.volumes.filter((v) => Boolean(v.pdfPath)).length;
            return (
              <div
                key={book.id}
                className="riwaq-pill rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-[var(--text-main)]">
                      {book.title}
                    </span>
                    {book.isFeatured && (
                      <span
                        className="px-2 py-0.5 rounded-full text-xs text-white"
                        style={{ backgroundColor: "var(--gold)" }}
                      >
                        مميز
                      </span>
                    )}
                    {!book.isPublished && (
                      <span className="px-2 py-0.5 rounded-full text-xs bg-amber-500/15 text-amber-600">
                        مسودة
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-2">
                    <span>{book.author}</span>
                    {book.science && <span>• {book.science.name}</span>}
                    <span className="inline-flex items-center gap-1 text-[var(--gold-dark)]">
                      • <FileText className="w-3 h-3" /> {pdfs}/{book.volumes.length} PDF
                    </span>
                    {book.supplements.length > 0 && (
                      <span>• {book.supplements.length} ملحق</span>
                    )}
                  </div>
                  {book.nodeLabels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {book.nodeLabels.map((lbl) => (
                        <span
                          key={lbl}
                          className="px-2.5 py-0.5 rounded-full text-xs riwaq-pill-soft text-[var(--text-muted)]"
                        >
                          {lbl}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/books/${book.slug}`}
                    target="_blank"
                    className="w-9 h-9 rounded-xl riwaq-pill-soft flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--gold-dark)]"
                    title="عرض في الموقع"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </Link>
                  <Link
                    href={`/admin/books/${book.id}`}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>تعديل والملفات</span>
                  </Link>
                  <button
                    type="button"
                    disabled={deletingId === book.id}
                    onClick={() => handleDelete(book.id, book.title)}
                    className="w-9 h-9 rounded-xl bg-red-500/10 text-red-600 hover:bg-red-500/20 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                    title="حذف الكتاب"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
