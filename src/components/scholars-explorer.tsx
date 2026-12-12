"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  GraduationCap,
  Headphones,
  MapPin,
  Search,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import { normalizeArabic } from "@/lib/arabic";
import { getFileUrl } from "@/lib/files";
import {
  SCHOLAR_ROLE_LABELS,
  type ScholarCardView,
} from "@/lib/scholars";

type RoleTab = "all" | "authors" | "teachers";

export function ScholarsExplorer({
  scholars,
}: {
  scholars: ScholarCardView[];
}) {
  const [roleTab, setRoleTab] = useState<RoleTab>("all");
  const [query, setQuery] = useState("");
  const [selectedHawza, setSelectedHawza] = useState<string>("all");

  const counts = useMemo(() => {
    const authors = scholars.filter(
      (s) => s.role === "author" || s.role === "both" || s.authoredBooksCount > 0
    ).length;
    const teachers = scholars.filter(
      (s) => s.role === "teacher" || s.role === "both" || s.taughtBooksCount > 0
    ).length;
    return { all: scholars.length, authors, teachers };
  }, [scholars]);

  const topHawzas = useMemo(() => {
    const freq = new Map<string, number>();
    for (const s of scholars) {
      if (s.hawza?.trim()) {
        const h = s.hawza.trim();
        freq.set(h, (freq.get(h) ?? 0) + 1);
      }
    }
    return [...freq.entries()]
      .filter(([, cnt]) => cnt >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);
  }, [scholars]);

  const filtered = useMemo(() => {
    const normQ = normalizeArabic(query);
    return scholars.filter((s) => {
      if (
        roleTab === "authors" &&
        !(s.role === "author" || s.role === "both" || s.authoredBooksCount > 0)
      ) {
        return false;
      }
      if (
        roleTab === "teachers" &&
        !(s.role === "teacher" || s.role === "both" || s.taughtBooksCount > 0)
      ) {
        return false;
      }
      if (selectedHawza !== "all" && s.hawza?.trim() !== selectedHawza) {
        return false;
      }
      if (normQ) {
        const haystack = normalizeArabic(
          `${s.name} ${s.title ?? ""} ${s.hawza ?? ""} ${s.era ?? ""} ${s.bio ?? ""}`
        );
        if (!haystack.includes(normQ)) return false;
      }
      return true;
    });
  }, [scholars, roleTab, selectedHawza, query]);

  return (
    <div className="space-y-5">
      {/* Filter & Search Bar */}
      <div className="riwaq-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Role Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "all", label: "الكل", count: counts.all, icon: Users },
                {
                  key: "authors",
                  label: "المؤلفون",
                  count: counts.authors,
                  icon: BookOpen,
                },
                {
                  key: "teachers",
                  label: "الأساتذة والمدرّسون",
                  count: counts.teachers,
                  icon: GraduationCap,
                },
              ] as const
            ).map((tab) => {
              const active = roleTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setRoleTab(tab.key)}
                  className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold transition cursor-pointer inline-flex items-center gap-2 border ${
                    active
                      ? "bg-[var(--gold)] text-white border-[var(--gold)] shadow-xs"
                      : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                  }`}
                >
                  <tab.icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-black/6 dark:bg-white/10 text-[var(--text-muted)]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[var(--gold)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بالاسم أو اللقب أو الحوزة..."
              className="w-full riwaq-pill-soft rounded-2xl ps-10 pe-4 py-2.5 text-xs sm:text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
            />
          </div>
        </div>

        {/* Hawza Quick Chips */}
        {topHawzas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-soft)]">
            <span className="text-[11px] font-semibold text-[var(--text-muted)] inline-flex items-center gap-1 me-1">
              <MapPin className="w-3.5 h-3.5 text-[var(--gold)]" />
              <span>الحوزة / المركز العلمي:</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedHawza("all")}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                selectedHawza === "all"
                  ? "bg-[var(--navy)] text-white"
                  : "riwaq-pill-soft text-[var(--text-muted)] hover:border-[var(--gold)]"
              }`}
            >
              الكل
            </button>
            {topHawzas.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setSelectedHawza(h)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                  selectedHawza === h
                    ? "bg-[var(--navy)] text-white"
                    : "riwaq-pill-soft text-[var(--text-muted)] hover:border-[var(--gold)]"
                }`}
              >
                {h}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scholars Cards Grid */}
      {filtered.length === 0 ? (
        <div className="riwaq-card p-10 text-center space-y-2">
          <Users className="w-10 h-10 mx-auto text-[var(--gold)] opacity-60" />
          <div className="font-bold text-sm text-[var(--text-main)]">
            لا توجد نتائج مطابقة للبحث
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            جرّب كلمة بحث أقصر أو اختر تبويب «الكل».
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((sc) => {
            const avatarUrl = getFileUrl(sc.avatarPath);
            const initials = sc.name
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0])
              .join("");

            return (
              <Link
                key={sc.id}
                href={`/scholars/${sc.slug}`}
                className="group riwaq-card p-5 flex flex-col justify-between gap-4 hover:border-[var(--gold)] transition-all hover:-translate-y-0.5"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={sc.name}
                        className="w-14 h-14 rounded-2xl object-cover border border-[var(--border-soft)] shrink-0 shadow-xs"
                      />
                    ) : (
                      <div
                        className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 text-white font-bold text-base shadow-xs border border-white/10"
                        style={{
                          background:
                            sc.role === "teacher"
                              ? "linear-gradient(145deg, #B5924C 0%, #8E6E2F 100%)"
                              : "linear-gradient(145deg, var(--navy) 0%, #173A6C 100%)",
                        }}
                      >
                        <span className="font-classical text-lg text-[#F0D9A3]">
                          {initials}
                        </span>
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            sc.role === "teacher"
                              ? "bg-[var(--navy)] text-[#F0D9A3]"
                              : sc.role === "both"
                              ? "bg-[var(--gold)] text-white"
                              : "bg-[var(--gold-soft)] text-[var(--gold-dark)]"
                          }`}
                        >
                          {SCHOLAR_ROLE_LABELS[sc.role]}
                        </span>
                        {sc.isFeatured && (
                          <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
                        )}
                      </div>

                      <h2 className="font-bold text-sm sm:text-base text-[var(--text-main)] group-hover:text-[var(--gold-dark)] transition leading-snug">
                        {sc.name}
                      </h2>

                      {sc.title && (
                        <p className="text-xs text-[var(--text-muted)] line-clamp-1">
                          {sc.title}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Hawza & Era */}
                  {(sc.hawza || sc.era) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      {sc.hawza && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full riwaq-pill-soft">
                          <MapPin className="w-3 h-3 text-[var(--gold)]" />
                          <span>{sc.hawza}</span>
                        </span>
                      )}
                      {sc.era && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full riwaq-pill-soft">
                          <Calendar className="w-3 h-3 text-[var(--gold)]" />
                          <span>{sc.era}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {sc.bio && (
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-3">
                      {sc.bio}
                    </p>
                  )}
                </div>

                {/* Footer Stats */}
                <div className="pt-3 border-t border-[var(--border-soft)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {sc.authoredBooksCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-[var(--gold-dark)]">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{sc.authoredBooksCount} مؤلَّف</span>
                      </span>
                    )}
                    {sc.taughtBooksCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-[var(--text-main)]">
                        <GraduationCap className="w-3.5 h-3.5 text-[var(--gold)]" />
                        <span>يُدرّس {sc.taughtBooksCount} كتاب</span>
                      </span>
                    )}
                    {sc.videosCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                        <Video className="w-3.5 h-3.5" />
                        <span>{sc.videosCount} مرئي</span>
                      </span>
                    )}
                    {(sc.audiosCount ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 text-[var(--gold-dark)]">
                        <Headphones className="w-3.5 h-3.5" />
                        <span>{sc.audiosCount} صوتي</span>
                      </span>
                    )}
                    {sc.authoredBooksCount === 0 &&
                      sc.taughtBooksCount === 0 &&
                      sc.videosCount === 0 &&
                      (sc.audiosCount ?? 0) === 0 && (
                        <span className="text-[var(--text-muted)]">ملف تعريفي</span>
                      )}
                  </div>
                  <span className="text-[var(--gold-dark)] group-hover:underline">
                    عرض الملف ←
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
