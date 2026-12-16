"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search as SearchIcon, X } from "lucide-react";
import type { FlattenedSelectOption } from "@/lib/tree";
import { normalizeArabic } from "@/lib/arabic";

/** Searchable picker for the curriculum tree: type to filter, or browse the indented tree. */
export function StagePicker({
  options,
  value,
  allLabel,
  placeholder,
  emptyLabel,
  onChange,
  labelId = "stage-label",
}: {
  options: FlattenedSelectOption[];
  value: string;
  allLabel: string;
  placeholder: string;
  emptyLabel: string;
  onChange: (slug: string) => void;
  labelId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.slug === value) ?? null;

  const items = useMemo(() => {
    const needle = normalizeArabic(q);
    const matched = needle ? options.filter((o) => normalizeArabic(o.pathLabel).includes(needle)) : options;
    return [{ slug: "", name: allLabel, pathLabel: "", depth: 0, id: -1, nodeType: "" } as FlattenedSelectOption, ...matched];
  }, [q, options, allLabel]);

  useEffect(() => {
    if (open) {
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else setQ("");
  }, [open]);
  // While typing, Enter picks the first match rather than "all".
  useEffect(() => setActive(q.trim() && items.length > 1 ? 1 : 0), [q, items.length]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function pick(slug: string) {
    onChange(slug);
    setOpen(false);
  }

  const searching = q.trim().length > 0;

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-labelledby={labelId}
        onClick={() => setOpen((v) => !v)}
        className={`w-full riwaq-pill rounded-2xl px-4 py-3 text-sm flex items-center justify-between gap-2 cursor-pointer ${open ? "border-[var(--gold)]" : ""}`}
      >
        <span className={`truncate text-start ${selected ? "text-[var(--text-main)] font-semibold" : "text-[var(--text-muted)]"}`}>
          {selected ? selected.pathLabel : allLabel}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open && (
        <div className="mt-2 rounded-2xl border border-[var(--border-soft)] overflow-hidden">
          <div className="flex items-center gap-2 px-3 border-b border-[var(--border-soft)]">
            <SearchIcon className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden />
            <input
              ref={inputRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(items.length - 1, a + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const it = items[active];
                  if (it) pick(it.slug);
                } else if (e.key === "Escape") {
                  e.stopPropagation();
                  setOpen(false);
                }
              }}
              placeholder={placeholder}
              aria-label={placeholder}
              role="combobox"
              aria-expanded
              aria-controls={`${labelId}-options`}
              aria-activedescendant={`${labelId}-opt-${active}`}
              className="flex-1 min-w-0 bg-transparent py-3 text-[15px] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {q && (
              <button type="button" aria-label={placeholder} onClick={() => setQ("")} className="w-8 h-8 flex items-center justify-center text-[var(--text-muted)] cursor-pointer">
                <X className="w-4 h-4" aria-hidden />
              </button>
            )}
          </div>
          <ul ref={listRef} id={`${labelId}-options`} role="listbox" className="max-h-[40vh] overflow-y-auto py-1">
            {items.length === 1 && searching && <li className="px-4 py-3 text-xs text-[var(--text-muted)]">{emptyLabel}</li>}
            {items.map((o, i) => {
              const isSel = o.slug === value;
              const parents = o.pathLabel.split(" › ").slice(0, -1).join(" › ");
              return (
                <li
                  key={o.id}
                  id={`${labelId}-opt-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSel}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o.slug)}
                  className={`px-4 py-2.5 cursor-pointer flex items-start gap-2 text-sm ${i === active ? "bg-[var(--pill-soft)]" : ""}`}
                  style={!searching && o.id !== -1 ? { paddingInlineStart: `${16 + o.depth * 14}px` } : undefined}
                >
                  <span className="flex-1 min-w-0">
                    <span className={`block leading-snug ${isSel ? "font-bold text-[var(--gold-dark)]" : o.depth === 0 || o.id === -1 ? "font-semibold text-[var(--text-main)]" : "text-[var(--text-main)]"}`}>
                      {o.name}
                    </span>
                    {searching && parents && <span className="block text-[11px] text-[var(--text-muted)] truncate">{parents}</span>}
                  </span>
                  {isSel && <Check className="w-4 h-4 text-[var(--gold-dark)] shrink-0 mt-0.5" aria-hidden />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
