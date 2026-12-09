"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  FileText,
  Filter,
  GraduationCap,
  Search as SearchIcon,
  X,
} from "lucide-react";
import type { FlattenedSelectOption } from "@/lib/tree";
import { useI18n } from "./i18n-provider";

interface ScienceOption {
  id: number;
  slug: string;
  name: string;
}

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
  const [filtersOpen, setFiltersOpen] = useState(Boolean(nodeSlug));

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  function navigateWith(overrides: {
    q?: string;
    node?: string;
    science?: string;
    pdf?: boolean;
    study?: boolean;
  }) {
    const nextQ = overrides.q !== undefined ? overrides.q : query;
    const nextNode = overrides.node !== undefined ? overrides.node : nodeSlug;
    const nextScience =
      overrides.science !== undefined ? overrides.science : scienceSlug;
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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    navigateWith({ q: query });
  }

  const activeAdvancedCount =
    (nodeSlug ? 1 : 0) + (onlyPdf ? 1 : 0) + (onlyStudy ? 1 : 0);
  const hasAnyFilter = Boolean(
    initialQuery || nodeSlug || scienceSlug || onlyPdf || onlyStudy
  );

  return (
    <div className="space-y-3">
      {/* Main Gold Search Pill */}
      <form onSubmit={handleSubmit}>
        <div
          className="w-full rounded-3xl p-1.5 sm:p-2 flex items-center gap-1.5 shadow-sm overflow-hidden"
          style={{ backgroundColor: "var(--gold-bar)" }}
        >
          <input
            type="search"
            name="q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search.placeholder}
            className="block flex-1 min-w-0 w-full appearance-none bg-transparent px-3 sm:px-4 py-2.5 sm:py-3 text-base leading-normal text-start text-white placeholder:text-white/85 focus:outline-none text-ellipsis"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                navigateWith({ q: "" });
              }}
              aria-label={t.search.clearSearch}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white/85 hover:text-white hover:bg-black/10 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            aria-label={t.search.executeSearch}
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:bg-black/15 transition shrink-0"
          >
            <SearchIcon className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>
      </form>

      {/* Instant Quick Filter Toggles + Collapsible Tree Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => navigateWith({ study: !onlyStudy })}
          className={`px-3.5 py-2 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 border ${
            onlyStudy
              ? "bg-[var(--navy)] text-white border-[var(--navy)]"
              : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
          }`}
        >
          <GraduationCap
            className={`w-3.5 h-3.5 ${
              onlyStudy ? "text-[#DFD0A8]" : "text-[var(--gold)]"
            }`}
          />
          <span>{t.search.onlyStudy}</span>
        </button>

        <button
          type="button"
          onClick={() => navigateWith({ pdf: !onlyPdf })}
          className={`px-3.5 py-2 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 border ${
            onlyPdf
              ? "bg-[var(--gold)] text-white border-[var(--gold)]"
              : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
          }`}
        >
          <FileText
            className={`w-3.5 h-3.5 ${
              onlyPdf ? "text-white" : "text-[var(--gold)]"
            }`}
          />
          <span>{t.search.onlyPdf}</span>
        </button>

        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          className={`px-3.5 py-2 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 border ${
            nodeSlug || filtersOpen
              ? "border-[var(--gold)] riwaq-pill text-[var(--gold-dark)]"
              : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
          }`}
        >
          <Filter className="w-3.5 h-3.5 text-[var(--gold)]" />
          <span>{t.search.advancedFilter}</span>
          {activeAdvancedCount > 0 && (
            <span
              className="w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
              style={{ backgroundColor: "var(--gold)" }}
            >
              {activeAdvancedCount}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${
              filtersOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {hasAnyFilter && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              router.replace("/search", { scroll: false });
            }}
            className="ms-auto inline-flex items-center gap-1 px-3 py-2 rounded-2xl text-xs font-medium riwaq-pill-soft text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t.search.clearFilters}</span>
          </button>
        )}
      </div>

      {/* Collapsible Hawza Tree Filter (Instant-apply on select) */}
      {filtersOpen && (
        <div className="riwaq-card p-3.5 sm:p-4">
          <select
            name="node"
            value={nodeSlug}
            onChange={(e) => navigateWith({ node: e.target.value })}
            aria-label={t.search.allNodesOption}
            className="w-full min-w-0 riwaq-pill rounded-2xl px-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
          >
            <option value="">{t.search.allNodesOption}</option>
            {treeOptions.map((opt) => (
              <option key={opt.id} value={opt.slug}>
                {opt.indentedLabel}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Single Clean Horizontal Science Filter Chips */}
      <div className="riwaq-pill rounded-2xl px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => navigateWith({ science: "" })}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition cursor-pointer ${
            !scienceSlug
              ? "bg-[var(--gold)] text-white"
              : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
          }`}
        >
          {t.common.all} ({totalBeforeScience})
        </button>
        {sciences.map((sc) => {
          const active = sc.slug === scienceSlug;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => navigateWith({ science: active ? "" : sc.slug })}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium shrink-0 transition cursor-pointer ${
                active
                  ? "bg-[var(--gold)] text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              {sc.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
