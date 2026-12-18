"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, FolderOpen } from "lucide-react";
import type { TreeNodeWithMeta } from "@/lib/tree";
import { useI18n } from "./i18n-provider";

export function PublicTreeExplorer({ tree }: { tree: TreeNodeWithMeta[] }) {
  const { isRtl, t } = useI18n();
  // Every branch starts closed so all the hawzas show at a glance.
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const arrow = isRtl ? "←" : "→";

  function toggle(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function renderBranch(nodes: TreeNodeWithMeta[]) {
    return (
      <div className="space-y-2.5">
        {nodes.map((node) => {
          const hasChildren = node.children.length > 0;
          const isCollapsed = !expanded.has(node.id);
          return (
            <div key={node.id}>
              <div className="riwaq-pill rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:border-[var(--gold)] transition">
                <div className="flex items-center gap-2.5 min-w-0">
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggle(node.id)}
                      aria-expanded={!isCollapsed}
                      aria-label={
                        isCollapsed
                          ? t.tree.expandBranches
                          : t.tree.collapseBranches
                      }
                      className="w-8 h-8 rounded-xl riwaq-pill-soft flex items-center justify-center shrink-0 cursor-pointer hover:border-[var(--gold)]"
                    >
                      {isCollapsed ? (
                        isRtl ? (
                          <ChevronLeft className="w-4 h-4 text-[var(--gold-dark)]" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[var(--gold-dark)]" />
                        )
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--gold-dark)]" />
                      )}
                    </button>
                  ) : (
                    <span className="w-8 h-8 rounded-xl riwaq-pill-soft flex items-center justify-center shrink-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: "var(--gold-dot)" }}
                      />
                    </span>
                  )}

                  <Link
                    href={`/tree/${node.slug}`}
                    className="min-w-0 group flex-1"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm sm:text-base text-[var(--text-main)] group-hover:text-[var(--gold-dark)] transition">
                        {node.name}
                      </span>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-xs font-medium"
                        style={{
                          backgroundColor:
                            node.depth === 0 ? "var(--navy)" : "var(--gold-soft)",
                          color:
                            node.depth === 0 ? "#FFFFFF" : "var(--gold-dark)",
                        }}
                      >
                        {node.nodeType}
                      </span>
                    </div>
                    {node.description && (
                      <p className="text-xs text-[var(--text-muted)] mt-1 line-clamp-1">
                        {node.description}
                      </p>
                    )}
                  </Link>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {hasChildren && (
                    <span className="hidden sm:inline px-2.5 py-1 rounded-full text-xs riwaq-pill-soft text-[var(--text-muted)]">
                      {node.children.length}{" "}
                      {node.children.length === 1
                        ? t.common.branchSingular
                        : t.common.branchesWord}
                    </span>
                  )}
                  <Link
                    href={`/tree/${node.slug}`}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white hover:opacity-95 transition"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    {node.totalUniqueBookIds.length} {t.common.booksWord} {arrow}
                  </Link>
                </div>
              </div>

              {hasChildren && !isCollapsed && (
                <div className="ms-4 sm:ms-6 ps-3.5 sm:ps-5 mt-2 border-s-2 border-[var(--gold)]/30">
                  {renderBranch(node.children)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (tree.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-[var(--border-soft)] p-10 text-center space-y-2">
        <FolderOpen className="w-10 h-10 mx-auto text-[var(--gold)] opacity-60" />
        <div className="font-bold text-sm">{t.tree.emptyTitle}</div>
        <p className="text-xs text-[var(--text-muted)]">
          {t.tree.emptyDescBefore}{" "}
          <Link href="/admin/tree" className="text-[var(--gold-dark)] underline">
            {t.home.emptyTreeLink}
          </Link>
          .
        </p>
      </div>
    );
  }

  return renderBranch(tree);
}
