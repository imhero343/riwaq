import Link from "next/link";
import { asc } from "drizzle-orm";
import { BookOpen } from "lucide-react";
import { db } from "@/db";
import { sciences } from "@/db/schema";
import { SectionHeader } from "@/components/section-header";

export const dynamic = "force-dynamic";
export const metadata = { title: "العلوم والتخصصات" };

export default async function SciencesPage() {
  const allSciences = await db.query.sciences.findMany({
    orderBy: [asc(sciences.sortOrder)],
    with: {
      books: { columns: { id: true } },
    },
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="riwaq-card p-6 space-y-5">
        <SectionHeader
          title="العلوم والتخصصات الحوزوية"
          subtitle="اختر العلم لاستعراض جميع متونه عبر المراحل"
          icon={<BookOpen className="w-5 h-5" />}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {allSciences.map((sc) => (
            <Link
              key={sc.id}
              href={`/sciences/${sc.slug}`}
              className="group riwaq-pill rounded-3xl p-5 flex flex-col justify-between gap-3 hover:border-[var(--gold)] transition"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: "var(--gold-dot)" }}
                    />
                    <h2 className="text-lg font-bold text-[var(--text-main)] group-hover:text-[var(--gold-dark)] transition">
                      {sc.name}
                    </h2>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs riwaq-pill-soft text-[var(--text-muted)]">
                    {sc.books.length} كتاب
                  </span>
                </div>
                {sc.description && (
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {sc.description}
                  </p>
                )}
              </div>
              <div className="text-xs font-medium text-[var(--gold-dark)] pt-1">
                تصفح كتب {sc.name} ←
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
