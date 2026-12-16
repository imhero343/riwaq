"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, GraduationCap, Search as SearchIcon, SlidersHorizontal, X } from "lucide-react";
import type { FlattenedSelectOption } from "@/lib/tree";
import { useI18n } from "./i18n-provider";

interface ScienceOption {
  id: number;
  slug: string;
  name: string;
}

/**
 * Search box + one row of science chips. The less used filters (study mode,
 * PDF only, curriculum stage) live in a sheet behind the "Filter" chip.
 */
export function SearchControls({
  initialQuery,
  nodeSlug,
  scienceSlug,
  onlyPdf,
  onlyStudy,
  treeOptions,
  sciences,
  totalBeforeScience,
}: {
  initialQuery: string;
  nodeSlug: string;
  scienceSlug: string;
  onlyPdf: boolean;
  onlyStudy: boolean;
  treeOptions: FlattenedSelectOption[];
  sciences: ScienceOption[];
  totalBeforeScience: number;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheetOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  function navigateWith(overrides: { q?: string; node?: string; science?: string; pdf?: boolean; study?: boolean }) {
    const nextQ = overrides.q !== undefined ? overrides.q : query;
    const nextNode = overrides.node !== undefined ? overrides.node : nodeSlug;
    const nextScience = overrides.science !== undefined ? overrides.science : scienceSlug;
    const nextPdf = overrides.pdf !== undefined ? overrides.pdf : onlyPdf;
    const nextStudy = overrides.study !== undefined ? overrides.study : onlyStudy;

    const params = new URLSearchParams();
    if (nextQ.trim()) params.set("q", nextQ.trim());
    if (nextNode) params.set("node", nextNode);
    if (nextScience) params.set("science", nextScience);
    if (nextPdf) params.set("pdf", "1");
    if (nextStudy) params.set("study", "1");
    const qs = params.toString();
    router.replace(qs ? `/search?${qs}` : "/search", { scroll: false });
  }

  const activeFilterCount = (nodeSlug ? 1 : 0) + (onlyPdf ? 1 : 0) + (onlyStudy ? 1 : 0);
  const chip = (active: boolean) =>
    `shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer border ${
      active
        ? "bg-[var(--gold)] text-white border-[var(--gold)]"
        : "riwaq-pill text-[var(--text-muted)] hover:text-[var(--text-main)]"
    }`;

  return (
    <div className="space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          navigateWith({ q: query });
          (document.activeElement as HTMLElement | null)?.blur();
        }}
        role="search"
      >
        <div className="riwaq-pill rounded-2xl h-12 flex items-center gap-2 ps-3.5 pe-1.5 focus-within:border-[var(--gold)] transition">
          <SearchIcon className="w-[18px] h-[18px] text-[var(--text-muted)] shrink-0" aria-hidden />
          <input
            type="search"
            name="q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search.placeholder}
            aria-label={t.search.placeholder}
            enterKeyHint="search"
            className="flex-1 min-w-0 bg-transparent text-[15px] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                navigateWith({ q: "" });
              }}
              aria-label={t.search.clearSearch}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden />
            </button>
          )}
        </div>
      </form>

      {/* One row: filter button, then sciences */}
      <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-haspopup="dialog"
          className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer transition ${
            activeFilterCount
              ? "border-[var(--gold)] text-[var(--gold-dark)] riwaq-pill"
              : "riwaq-pill text-[var(--text-main)]"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden />
          {t.search.filterShort}
          {activeFilterCount > 0 && (
            <span className="w-4.5 h-4.5 min-w-[18px] rounded-full text-[10px] font-bold text-white flex items-center justify-center bg-[var(--gold)]">
              {activeFilterCount}
            </span>
          )}
        </button>
        <span className="w-px h-5 bg-[var(--border-soft)] shrink-0" aria-hidden />
        <button type="button" onClick={() => navigateWith({ science: "" })} className={chip(!scienceSlug)}>
          {t.common.all}
          <span className="opacity-75 ms-1 tabular-nums">{totalBeforeScience}</span>
        </button>
        {sciences.map((sc) => {
          const active = sc.slug === scienceSlug;
          return (
            <button key={sc.id} type="button" onClick={() => navigateWith({ science: active ? "" : sc.slug })} className={chip(active)} aria-pressed={active}>
              {sc.name}
            </button>
          );
        })}
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={t.search.filtersTitle}>
          <div className="fixed inset-0 bg-black/50" onClick={() => setSheetOpen(false)} />
          <div className="relative z-10 w-full sm:max-w-md bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl border border-[var(--border-soft)] p-5 space-y-4 shadow-2xl pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-[var(--text-main)]">{t.search.filtersTitle}</h2>
              <button type="button" aria-label={t.common.close} onClick={() => setSheetOpen(false)} className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--border-soft)] divide-y divide-[var(--border-soft)]">
              {(
                [
                  { on: onlyStudy, label: t.search.onlyStudy, Icon: GraduationCap, toggle: () => navigateWith({ study: !onlyStudy }) },
                  { on: onlyPdf, label: t.search.onlyPdf, Icon: FileText, toggle: () => navigateWith({ pdf: !onlyPdf }) },
                ] as const
              ).map(({ on, label, Icon, toggle }) => (
                <button
                  key={label}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={toggle}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-sm text-[var(--text-main)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[var(--gold)]" aria-hidden />
                    {label}
                  </span>
                  <span className={`w-10 h-6 rounded-full p-0.5 flex transition-colors ${on ? "justify-end bg-[var(--gold)]" : "justify-start bg-black/15 dark:bg-white/15"}`}>
                    <span className="block w-5 h-5 rounded-full bg-white shadow" />
                  </span>
                </button>
              ))}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-muted)]">{t.search.stageLabel}</span>
              <select
                name="node"
                value={nodeSlug}
                onChange={(e) => navigateWith({ node: e.target.value })}
                className="w-full riwaq-pill rounded-2xl px-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
              >
                <option value="">{t.search.allNodesOption}</option>
                {treeOptions.map((opt) => (
                  <option key={opt.id} value={opt.slug}>
                    {opt.indentedLabel}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex gap-2 pt-1">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => navigateWith({ node: "", pdf: false, study: false })}
                  className="px-4 py-3 rounded-2xl text-sm riwaq-pill text-[var(--text-muted)] cursor-pointer"
                >
                  {t.search.clearFilters}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="flex-1 px-4 py-3 rounded-2xl text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--navy)" }}
              >
                {t.search.done}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
