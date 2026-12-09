"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ExternalLink,
  FolderPlus,
  GitBranch,
  Globe,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import type { NodeTranslationMap } from "@/db/schema";
import { useI18n } from "@/components/i18n-provider";
import {
  buildHierarchyTree,
  flattenTreeForSelect,
  getDescendantNodeIds,
  getNodeAncestors,
  NODE_TYPE_PRESETS,
  type FlatTreeNode,
  type TreeNodeWithMeta,
} from "@/lib/tree";

interface NodeBookLinkRow {
  id: number;
  nodeId: number;
  bookId: number;
  term: string | null;
  book: { id: number; slug: string; title: string; author: string };
}

interface SimpleBook {
  id: number;
  title: string;
  author: string;
}

export function TreeBuilder({
  initialNodes,
  initialLinks,
  allBooks,
}: {
  initialNodes: FlatTreeNode[];
  initialLinks: NodeBookLinkRow[];
  allBooks: SimpleBook[];
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [nodes, setNodes] = useState<FlatTreeNode[]>(initialNodes);
  const [links, setLinks] = useState<NodeBookLinkRow[]>(initialLinks);
  const [selectedId, setSelectedId] = useState<number | null>(
    initialNodes[0]?.id ?? null
  );
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Create root / child modal-less inline forms
  const [newRootName, setNewRootName] = useState("");
  const [newRootType, setNewRootType] = useState("حوزة / منهج");
  const [showRootForm, setShowRootForm] = useState(initialNodes.length === 0);

  const [newChildName, setNewChildName] = useState("");
  const [newChildType, setNewChildType] = useState("مرحلة");
  const [newChildDesc, setNewChildDesc] = useState("");

  // Edit selected node form state synced on selection
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId]
  );

  const [editName, setEditName] = useState(selectedNode?.name ?? "");
  const [editType, setEditType] = useState(selectedNode?.nodeType ?? "مرحلة");
  const [editDesc, setEditDesc] = useState(selectedNode?.description ?? "");
  const [editParentId, setEditParentId] = useState<string>(
    selectedNode?.parentId ? String(selectedNode.parentId) : ""
  );
  const [showNodeTranslations, setShowNodeTranslations] = useState(false);
  const [editFaName, setEditFaName] = useState(selectedNode?.translations?.fa?.name ?? "");
  const [editFaType, setEditFaType] = useState(selectedNode?.translations?.fa?.nodeType ?? "");
  const [editFaDesc, setEditFaDesc] = useState(selectedNode?.translations?.fa?.description ?? "");
  const [editEnName, setEditEnName] = useState(selectedNode?.translations?.en?.name ?? "");
  const [editEnType, setEditEnType] = useState(selectedNode?.translations?.en?.nodeType ?? "");
  const [editEnDesc, setEditEnDesc] = useState(selectedNode?.translations?.en?.description ?? "");

  // Attach book state
  const [bookSearch, setBookSearch] = useState("");
  const [selectedBookId, setSelectedBookId] = useState("");
  const [bookTerm, setBookTerm] = useState("");

  const tree = useMemo(() => buildHierarchyTree(nodes, links), [nodes, links]);
  const flatOptions = useMemo(() => flattenTreeForSelect(tree), [tree]);

  const selectedAncestors = useMemo(
    () => (selectedId ? getNodeAncestors(nodes, selectedId) : []),
    [nodes, selectedId]
  );

  const selectedDescendants = useMemo(
    () => (selectedId ? getDescendantNodeIds(nodes, selectedId) : []),
    [nodes, selectedId]
  );

  const selectedLinks = useMemo(
    () => links.filter((l) => l.nodeId === selectedId),
    [links, selectedId]
  );

  const filteredBooksToAdd = useMemo(() => {
    const linkedBookIds = new Set(selectedLinks.map((l) => l.bookId));
    const q = bookSearch.trim().toLowerCase();
    return allBooks.filter((b) => {
      if (linkedBookIds.has(b.id)) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
      );
    });
  }, [allBooks, selectedLinks, bookSearch]);

  function selectNode(node: FlatTreeNode) {
    setSelectedId(node.id);
    setEditName(node.name);
    setEditType(node.nodeType);
    setEditDesc(node.description ?? "");
    setEditParentId(node.parentId ? String(node.parentId) : "");
    setEditFaName(node.translations?.fa?.name ?? "");
    setEditFaType(node.translations?.fa?.nodeType ?? "");
    setEditFaDesc(node.translations?.fa?.description ?? "");
    setEditEnName(node.translations?.en?.name ?? "");
    setEditEnType(node.translations?.en?.nodeType ?? "");
    setEditEnDesc(node.translations?.en?.description ?? "");
    // Smart default child type based on parent
    if (node.nodeType.includes("حوزة") || node.nodeType.includes("منهج")) {
      setNewChildType("مستوى");
    } else if (node.nodeType.includes("مستوى")) {
      setNewChildType("مرحلة");
    } else if (node.nodeType.includes("مرحلة") || node.nodeType.includes("سنة")) {
      setNewChildType("فصل دراسي");
    } else {
      setNewChildType("مرحلة");
    }
    setFeedback(null);
  }

  async function refreshFromServer(nextSelectedId?: number | null) {
    const res = await fetch("/api/admin/tree");
    if (!res.ok) return;
    const data = await res.json();
    setNodes(data.nodes);
    setLinks(data.links);
    const targetId = nextSelectedId !== undefined ? nextSelectedId : selectedId;
    if (targetId) {
      const found = (data.nodes as FlatTreeNode[]).find((n) => n.id === targetId);
      if (found) {
        selectNode(found);
      } else {
        setSelectedId(data.nodes[0]?.id ?? null);
      }
    }
    router.refresh();
  }

  function toggleCollapse(id: number) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function expandAll() {
    setCollapsedIds(new Set());
  }

  function collapseAll() {
    setCollapsedIds(new Set(nodes.map((n) => n.id)));
  }

  async function handleCreateRoot(e: React.FormEvent) {
    e.preventDefault();
    if (!newRootName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/tree", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentId: null,
          name: newRootName,
          nodeType: newRootType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "تعذر الإضافة" });
        return;
      }
      setNewRootName("");
      setShowRootForm(false);
      await refreshFromServer(data.node.id);
      setFeedback({ type: "ok", text: `تم إنشاء «${data.node.name}» بنجاح` });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateChild(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNode || !newChildName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/tree", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentId: selectedNode.id,
          name: newChildName,
          nodeType: newChildType,
          description: newChildDesc || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "تعذر إضافة الفرع" });
        return;
      }
      // Make sure parent stays expanded
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        next.delete(selectedNode.id);
        return next;
      });
      setNewChildName("");
      setNewChildDesc("");
      await refreshFromServer(selectedNode.id);
      setFeedback({
        type: "ok",
        text: `تمت إضافة «${data.node.name}» داخل «${selectedNode.name}»`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateSelected(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNode) return;
    setBusy(true);
    setFeedback(null);
    try {
      const translations: NodeTranslationMap = {
        fa: {
          name: editFaName.trim() || undefined,
          nodeType: editFaType.trim() || undefined,
          description: editFaDesc.trim() || undefined,
        },
        en: {
          name: editEnName.trim() || undefined,
          nodeType: editEnType.trim() || undefined,
          description: editEnDesc.trim() || undefined,
        },
      };
      const res = await fetch(`/api/admin/tree/${selectedNode.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          nodeType: editType,
          description: editDesc || null,
          translations,
          parentId: editParentId ? Number(editParentId) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "تعذر حفظ التعديل" });
        return;
      }
      await refreshFromServer(selectedNode.id);
      setFeedback({ type: "ok", text: "تم حفظ تعديلات العقدة بنجاح" });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteNode(node: FlatTreeNode) {
    const descCount = getDescendantNodeIds(nodes, node.id).length - 1;
    const msg =
      descCount > 0
        ? `حذف «${node.name}» وجميع الفروع التابعة لها (${descCount} فرع)؟\n(ملاحظة: الكتب والملفات نفسها لن تُحذف من المكتبة)`
        : `حذف «${node.name}» من الشجرة؟\n(الكتب نفسها لن تُحذف من المكتبة)`;
    if (!confirm(msg)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/tree/${node.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await refreshFromServer(node.parentId ?? null);
        setFeedback({ type: "ok", text: `تم حذف «${node.name}»` });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleReorder(nodeId: number, direction: "up" | "down") {
    setBusy(true);
    try {
      await fetch("/api/admin/tree/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId, direction }),
      });
      await refreshFromServer(selectedId);
    } finally {
      setBusy(false);
    }
  }

  async function handleAttachBook(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNode || !selectedBookId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/tree/${selectedNode.id}/books`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: Number(selectedBookId),
          term: bookTerm || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "تعذر ربط الكتاب" });
        return;
      }
      setSelectedBookId("");
      setBookTerm("");
      await refreshFromServer(selectedNode.id);
      setFeedback({ type: "ok", text: "تم ربط الكتاب بهذه المرحلة" });
    } finally {
      setBusy(false);
    }
  }

  async function handleDetachBook(linkId: number) {
    setBusy(true);
    try {
      await fetch(`/api/admin/tree/books/${linkId}`, { method: "DELETE" });
      await refreshFromServer(selectedId);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetTree() {
    if (
      !confirm(
        "هل تريد مسح الشجرة الحالية بالكامل والبدء ببناء شجرتك من الصفر؟\n(الكتب وملفات الـ PDF المرفوعة ستبقى محفوظة بالكامل ولن تُحذف)"
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/tree?reset=1", { method: "DELETE" });
      if (res.ok) {
        setNodes([]);
        setLinks([]);
        setSelectedId(null);
        setShowRootForm(true);
        router.refresh();
        setFeedback({
          type: "ok",
          text: "تم تفريغ الشجرة — يمكنك الآن بناء هيكلتك الكاملة من الصفر",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  function renderTreeBranch(branchNodes: TreeNodeWithMeta[]) {
    return (
      <div className="space-y-1.5">
        {branchNodes.map((node, index) => {
          const isSelected = node.id === selectedId;
          const hasChildren = node.children.length > 0;
          const isCollapsed = collapsedIds.has(node.id);
          const canMoveUp = index > 0;
          const canMoveDown = index < branchNodes.length - 1;

          return (
            <div key={node.id}>
              <div
                onClick={() => selectNode(node)}
                className={`group rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition border ${
                  isSelected
                    ? "bg-[var(--gold)]/15 border-[var(--gold)]"
                    : "riwaq-pill hover:border-[var(--gold)]/60"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        toggleCollapse(node.id);
                      }}
                      className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-black/5 shrink-0 cursor-pointer"
                    >
                      {isCollapsed ? (
                        <ChevronLeft className="w-4 h-4 text-[var(--gold-dark)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--gold-dark)]" />
                      )}
                    </button>
                  ) : (
                    <span className="w-6 h-6 flex items-center justify-center shrink-0">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: "var(--gold-dot)" }}
                      />
                    </span>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-sm text-[var(--text-main)] truncate">
                        {node.name}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-xs font-medium"
                        style={{
                          backgroundColor:
                            node.depth === 0
                              ? "var(--navy)"
                              : "var(--gold-soft)",
                          color:
                            node.depth === 0 ? "#FFFFFF" : "var(--gold-dark)",
                        }}
                      >
                        {node.nodeType}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-muted)] flex items-center gap-2 mt-0.5">
                      {hasChildren && <span>{node.children.length} فروع</span>}
                      <span>
                        {node.directBookIds.length > 0
                          ? `${node.directBookIds.length} مقرر مباشر`
                          : node.totalUniqueBookIds.length > 0
                          ? `${node.totalUniqueBookIds.length} مقرر بالفروع`
                          : "فارغ"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quick Reorder & Delete */}
                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(ev) => ev.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={!canMoveUp || busy}
                    onClick={() => handleReorder(node.id, "up")}
                    title="تحريك للأعلى"
                    className="w-7 h-7 rounded-lg riwaq-pill-soft flex items-center justify-center disabled:opacity-30 cursor-pointer hover:border-[var(--gold)]"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canMoveDown || busy}
                    onClick={() => handleReorder(node.id, "down")}
                    title="تحريك للأسفل"
                    className="w-7 h-7 rounded-lg riwaq-pill-soft flex items-center justify-center disabled:opacity-30 cursor-pointer hover:border-[var(--gold)]"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {hasChildren && !isCollapsed && (
                <div className="mr-5 pr-3 mt-1.5 border-r-2 border-[var(--gold)]/30">
                  {renderTreeBranch(node.children)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="riwaq-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl riwaq-pill flex items-center justify-center text-[var(--gold)] shrink-0">
            <GitBranch className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--text-main)]">
              باني الشجرة الحوزوية (تحكم كامل)
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              أنشئ الحوزات والمستويات (المقدمات، السطوح...) وبداخلها أي عدد من المراحل أو
              السنوات أو الفصول بعمق غير محدود، واربط الكتب بأي عقدة.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowRootForm((v) => !v)}
            className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: "var(--gold)" }}
          >
            <FolderPlus className="w-4 h-4" />
            <span>إضافة جذر رئيسي</span>
          </button>
          {nodes.length > 0 && (
            <button
              type="button"
              onClick={handleResetTree}
              disabled={busy}
              className="px-3.5 py-2.5 rounded-2xl text-xs font-semibold bg-red-500/10 text-red-600 hover:bg-red-500/20 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تفريغ والبدء من الصفر</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-medium border ${
            feedback.type === "ok"
              ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
              : "bg-red-500/10 text-red-600 border-red-500/20"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Inline Root Creation Card */}
      {showRootForm && (
        <form
          onSubmit={handleCreateRoot}
          className="riwaq-card p-5 space-y-3 border-[var(--gold)]"
        >
          <div className="font-bold text-sm text-[var(--gold-dark)]">
            إنشاء جذر رئيسي جديد في الشجرة (مثلاً: اسم حوزة، مدرسة، أو مستوى رئيسي)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <input
              required
              value={newRootName}
              onChange={(e) => setNewRootName(e.target.value)}
              placeholder="الاسم (مثلاً: حوزة النجف الأشرف أو المقدمات)"
              className="sm:col-span-6 riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
            />
            <input
              value={newRootType}
              onChange={(e) => setNewRootType(e.target.value)}
              placeholder="التسمية (حوزة / مستوى / منهج)"
              className="sm:col-span-4 riwaq-pill rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
            />
            <button
              type="submit"
              disabled={busy}
              className="sm:col-span-2 rounded-2xl py-2.5 text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--navy)" }}
            >
              إنشاء
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {NODE_TYPE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNewRootType(preset)}
                className={`px-3 py-1 rounded-full text-xs cursor-pointer transition ${
                  newRootType === preset
                    ? "bg-[var(--gold)] text-white"
                    : "riwaq-pill-soft text-[var(--text-muted)]"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </form>
      )}

      {/* Two-Column Builder Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Right Column: Interactive Tree Outline */}
        <section className="xl:col-span-6 riwaq-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold text-sm">
              الهيكل الشجري ({nodes.length} عقدة)
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={expandAll}
                className="px-2.5 py-1 rounded-xl riwaq-pill-soft text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                فتح الكل
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="px-2.5 py-1 rounded-xl riwaq-pill-soft text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                طي الكل
              </button>
            </div>
          </div>

          {tree.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-soft)] p-8 text-center space-y-2">
              <GitBranch className="w-8 h-8 mx-auto text-[var(--gold)] opacity-60" />
              <div className="font-bold text-sm">الشجرة فارغة حالياً</div>
              <p className="text-xs text-[var(--text-muted)]">
                ابدأ بإضافة جذر رئيسي من النموذج أعلاه ثم أضف تحته المستويات والمراحل كما تشاء.
              </p>
            </div>
          ) : (
            renderTreeBranch(tree)
          )}
        </section>

        {/* Left Column: Selected Node Inspector */}
        <section className="xl:col-span-6 space-y-4">
          {!selectedNode ? (
            <div className="riwaq-card p-8 text-center text-sm text-[var(--text-muted)]">
              اختر أي عقدة من الشجرة على اليمين لإضافة فروع بداخلها أو تعديلها أو ربط الكتب بها.
            </div>
          ) : (
            <>
              {/* Quick Add Child under Selected Node */}
              <form
                onSubmit={handleCreateChild}
                className="riwaq-card p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">
                      المسار الحالي: {selectedAncestors.map((a) => a.name).join(" › ")}
                    </div>
                    <h2 className="font-bold text-base text-[var(--text-main)] mt-0.5 flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-[var(--gold)]" />
                      <span>إضافة فرع داخل «{selectedNode.name}»</span>
                    </h2>
                  </div>
                  <Link
                    href={`/tree/${selectedNode.slug}`}
                    target="_blank"
                    className="px-3 py-1.5 rounded-xl text-xs riwaq-pill-soft text-[var(--gold-dark)] inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>معاينة</span>
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    required
                    value={newChildName}
                    onChange={(e) => setNewChildName(e.target.value)}
                    placeholder="اسم الفرع (مثلاً: المرحلة الأولى، المرحلة الخامسة، الفصل الأول...)"
                    className="sm:col-span-7 riwaq-pill rounded-2xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
                  />
                  <input
                    value={newChildType}
                    onChange={(e) => setNewChildType(e.target.value)}
                    placeholder="نوع الفرع"
                    className="sm:col-span-5 riwaq-pill rounded-2xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {NODE_TYPE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewChildType(preset)}
                      className={`px-2.5 py-1 rounded-full text-xs cursor-pointer transition ${
                        newChildType === preset
                          ? "bg-[var(--gold)] text-white"
                          : "riwaq-pill-soft text-[var(--text-muted)]"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    value={newChildDesc}
                    onChange={(e) => setNewChildDesc(e.target.value)}
                    placeholder="وصف مختصر لهذا الفرع (اختياري)"
                    className="flex-1 riwaq-pill rounded-2xl px-3.5 py-2 text-xs focus:outline-none focus:border-[var(--gold)]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-2xl text-xs font-semibold text-white cursor-pointer shrink-0"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    + إضافة الفرع
                  </button>
                </div>
              </form>

              {/* Linked Books in this Node */}
              <div className="riwaq-card p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[var(--gold)]" />
                  <h3 className="font-bold text-sm">
                    المقررات المرتبطة مباشرة بـ «{selectedNode.name}» ({selectedLinks.length})
                  </h3>
                </div>

                {selectedLinks.length > 0 && (
                  <div className="space-y-2">
                    {selectedLinks.map((lnk) => (
                      <div
                        key={lnk.id}
                        className="riwaq-pill rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-[var(--text-main)]">
                            {lnk.book.title}
                          </span>
                          <span className="text-[var(--text-muted)] mr-1.5">
                            — {lnk.book.author}
                          </span>
                          {lnk.term && (
                            <span className="mr-2 px-2 py-0.5 rounded-full riwaq-pill-soft text-[var(--gold-dark)]">
                              {lnk.term}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDetachBook(lnk.id)}
                          className="text-red-500 hover:text-red-700 px-2 py-1 rounded-lg bg-red-500/10 cursor-pointer shrink-0"
                        >
                          إزالة
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAttachBook} className="space-y-2.5 pt-1">
                  <input
                    type="search"
                    value={bookSearch}
                    onChange={(e) => setBookSearch(e.target.value)}
                    placeholder="ابحث في كتب المكتبة للربط السريع..."
                    className="w-full riwaq-pill-soft rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select
                      required
                      value={selectedBookId}
                      onChange={(e) => setSelectedBookId(e.target.value)}
                      className="sm:col-span-6 riwaq-pill rounded-xl px-3 py-2.5 text-xs focus:outline-none"
                    >
                      <option value="">— اختر كتاباً لربطه هنا —</option>
                      {filteredBooksToAdd.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.author})
                        </option>
                      ))}
                    </select>
                    <input
                      value={bookTerm}
                      onChange={(e) => setBookTerm(e.target.value)}
                      placeholder="ملاحظة / فصل (اختياري)"
                      className="sm:col-span-4 riwaq-pill rounded-xl px-3 py-2.5 text-xs focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !selectedBookId}
                      className="sm:col-span-2 rounded-xl py-2.5 text-xs font-semibold text-white inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: "var(--navy)" }}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>ربط</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Edit / Move / Delete Selected Node */}
              <form
                onSubmit={handleUpdateSelected}
                className="riwaq-card p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm">
                    تعديل أو نقل «{selectedNode.name}»
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleDeleteNode(selectedNode)}
                    className="px-3 py-1.5 rounded-xl text-xs bg-red-500/10 text-red-600 hover:bg-red-500/20 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف العقدة</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold block">الاسم</label>
                    <input
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full riwaq-pill rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold block">
                      نوع / تسمية المستوى (تسمية حرة)
                    </label>
                    <input
                      required
                      value={editType}
                      onChange={(e) => setEditType(e.target.value)}
                      className="w-full riwaq-pill rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold block">
                    العقدة الأب (لنقل هذا الفرع لأي مكان آخر في الشجرة)
                  </label>
                  <select
                    value={editParentId}
                    onChange={(e) => setEditParentId(e.target.value)}
                    className="w-full riwaq-pill rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--gold)]"
                  >
                    <option value="">— جذر رئيسي (أعلى مستوى في الشجرة) —</option>
                    {flatOptions
                      .filter((opt) => !selectedDescendants.includes(opt.id))
                      .map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.indentedLabel}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold block">الوصف</label>
                  <textarea
                    rows={2}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full riwaq-pill rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-[var(--gold)]"
                  />
                </div>

                {/* Collapsible Translations for Selected Node */}
                <div className="riwaq-pill rounded-2xl p-3.5 space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowNodeTranslations((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 text-xs font-bold cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[var(--gold-dark)]">
                      <Globe className="w-3.5 h-3.5" />
                      <span>{t.admin.translationsTitle}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--text-muted)] transition-transform ${
                        showNodeTranslations ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {showNodeTranslations && (
                    <div className="space-y-3 pt-2 border-t border-[var(--border-soft)]">
                      <div className="space-y-2" dir="rtl">
                        <div className="text-xs font-bold text-[var(--gold-dark)]">
                          {t.admin.persianSection}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            value={editFaName}
                            onChange={(e) => setEditFaName(e.target.value)}
                            placeholder="نام به فارسی"
                            className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs focus:outline-none"
                          />
                          <input
                            value={editFaType}
                            onChange={(e) => setEditFaType(e.target.value)}
                            placeholder="نوع (حوزه / سطح / پایه)"
                            className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs focus:outline-none"
                          />
                        </div>
                        <input
                          value={editFaDesc}
                          onChange={(e) => setEditFaDesc(e.target.value)}
                          placeholder="توضیح کوتاه به فارسی"
                          className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>

                      <div className="space-y-2" dir="ltr">
                        <div className="text-xs font-bold text-[var(--gold-dark)]">
                          {t.admin.englishSection}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            value={editEnName}
                            onChange={(e) => setEditEnName(e.target.value)}
                            placeholder="Node name in English"
                            className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs focus:outline-none"
                          />
                          <input
                            value={editEnType}
                            onChange={(e) => setEditEnType(e.target.value)}
                            placeholder="Type (Seminary / Level / Stage)"
                            className="riwaq-pill-soft rounded-xl px-3 py-2 text-xs focus:outline-none"
                          />
                        </div>
                        <input
                          value={editEnDesc}
                          onChange={(e) => setEditEnDesc(e.target.value)}
                          placeholder="Short description in English"
                          className="w-full riwaq-pill-soft rounded-xl px-3 py-2 text-xs focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>حفظ التعديلات</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
