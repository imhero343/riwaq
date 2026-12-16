"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  Share2,
  Cloud,
  CloudOff,
  CloudUpload,
  Eraser,
  Hand,
  Highlighter,
  ListOrdered,
  Loader2,
  PenLine,
  Redo2,
  StickyNote,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { READER_MESSAGES } from "@/lib/reader-i18n";
import {
  HIGHLIGHT_COLORS,
  NOTE_COLOR,
  PEN_COLORS,

  loadLocalAnnotations,
  mergeAnnotations,
  syncAnnotations,
  newId,
  saveLocalAnnotations,
  type AnnotationItem,
  type AnnotationMap,
  type NoteItem,
} from "@/lib/annotations";
import { PdfPage, type ReaderTool } from "./pdf-page";
import { Sheet } from "./sheet";
import { ShareSheet, type PublicShare } from "./share-sheet";

export interface ReaderVolume {
  id: number;
  title: string;
  pdfUrl: string;
  /** File size, when known: lets the reader fetch only the parts it needs. */
  pdfSizeBytes?: number | null;
}

interface UndoEntry {
  before: AnnotationItem | undefined;
  after: AnnotationItem;
}

type NoteDraft = { mode: "new"; page: number; x: number; y: number; text: string } | { mode: "edit"; note: NoteItem; text: string };

const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3];

export function BookReader({
  bookSlug,
  bookTitle,
  volumes,
  volumeId,
  initialPage,
  user,
  initialShareToken = null,
  publishedShares = [],
  classShares = [],
  myClasses = [],
  canPublish = false,
}: {
  bookSlug: string;
  bookTitle: string;
  volumes: ReaderVolume[];
  volumeId: number;
  initialPage: number | null;
  user: { id: number; name: string } | null;
  /** Open with someone's shared annotations shown as a layer (?share=…). */
  initialShareToken?: string | null;
  /** Teachers' shares published on this book (for the "teachers' annotations" list). */
  publishedShares?: PublicShare[];
  /** Shares sent to the classes I joined. */
  classShares?: PublicShare[];
  /** My classes, when I teach (to share with one class). */
  myClasses?: Array<{ id: number; name: string }>;
  canPublish?: boolean;
}) {
  const { locale, isRtl } = useI18n();
  const r = READER_MESSAGES[locale];
  const volume = volumes.find((v) => v.id === volumeId) ?? volumes[0];

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [progress, setProgress] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const [defaultRatio, setDefaultRatio] = useState(1.45);
  const [containerWidth, setContainerWidth] = useState(0);
  const [zoomIdx, setZoomIdx] = useState(0);
  const [tool, setTool] = useState<ReaderTool>("hand");
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [hlColor, setHlColor] = useState(HIGHLIGHT_COLORS[0]);
  const [items, setItems] = useState<AnnotationMap>({});
  const [loaded, setLoaded] = useState(false);
  const [currentPage, setCurrentPage] = useState(initialPage ?? 1);
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState<NoteDraft | null>(null);
  const [loginPrompt, setLoginPrompt] = useState(false);
  const [goTo, setGoTo] = useState<string | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[][]>([]);
  const [redoStack, setRedoStack] = useState<UndoEntry[][]>([]);
  const [layer, setLayer] = useState<{ share: PublicShare; items: AnnotationItem[] } | null>(null);
  const [layerVisible, setLayerVisible] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [layerNote, setLayerNote] = useState<NoteItem | null>(null);
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "synced" | "offline">("idle");

  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollRoot, setScrollRoot] = useState<HTMLDivElement | null>(null);
  const pageEls = useRef(new Map<number, HTMLDivElement>());
  const didInitialScroll = useRef(false);
  const initialPageRef = useRef(initialPage);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const numPages = pdf?.numPages ?? 0;
  const zoom = ZOOMS[zoomIdx];
  const baseWidth = Math.max(0, Math.min(containerWidth - 16, 980));
  const pageWidth = Math.round(baseWidth * zoom);
  const storageKey = `riwaq-reader-page-${volume.id}`;

  // ---- Load the PDF -------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    let doc: PDFDocumentProxy | null = null;
    setPdf(null);
    setLoadError(false);
    setProgress(0);
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
        const common = {
          cMapUrl: "/pdfjs/cmaps/",
          cMapPacked: true,
          standardFontDataUrl: "/pdfjs/standard_fonts/",
        };
        // Files on another origin (Vercel Blob) don't expose "Accept-Ranges" to the page, so pdf.js
        // would download the whole book before showing a page. With a known size we fetch the
        // byte ranges ourselves (a plain "bytes=a-b" range needs no CORS preflight).
        const crossOrigin = new URL(volume.pdfUrl, window.location.href).origin !== window.location.origin;
        const size = volume.pdfSizeBytes ?? 0;

        const openWhole = () => {
          const task = pdfjs.getDocument({ ...common, url: volume.pdfUrl });
          task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
            if (total) setProgress(Math.min(99, Math.round((loaded / total) * 100)));
          };
          return task.promise;
        };

        const openRanged = async () => {
          const transport = new pdfjs.PDFDataRangeTransport(size, null);
          let failRange: (err: unknown) => void = () => {};
          const failed = new Promise<never>((_, reject) => (failRange = reject));
          failed.catch(() => {}); // later failures (once open) are only logged
          transport.requestDataRange = (begin: number, end: number) => {
            fetch(volume.pdfUrl, { headers: { Range: `bytes=${begin}-${end - 1}` } })
              .then(async (res) => {
                if (!res.ok) throw new Error(`range ${res.status}`);
                const data = new Uint8Array(await res.arrayBuffer());
                // A server that ignores Range sends the whole file (200): hand it over from byte 0.
                transport.onDataRange(res.status === 206 ? begin : 0, data);
              })
              .catch((err) => {
                console.error("pdf range failed", err);
                failRange(err);
              });
          };
          const task = pdfjs.getDocument({ ...common, range: transport, length: size, disableAutoFetch: true, rangeChunkSize: 256 * 1024 });
          transport.transportReady();
          try {
            return await Promise.race([task.promise, failed]);
          } catch (err) {
            void task.destroy();
            throw err;
          }
        };

        if (crossOrigin && size > 0) {
          try {
            doc = await openRanged();
          } catch (err) {
            // Wrong size on record, or ranges blocked: fall back to downloading the whole file.
            console.warn("ranged open failed, loading the whole file", err);
            if (cancelled) return;
            doc = await openWhole();
          }
        } else {
          doc = await openWhole();
        }
        if (cancelled) {
          doc.destroy();
          return;
        }
        // Size the placeholders from an inner page (page 1 is often a cover of a different size).
        const sample = await doc.getPage(Math.min(doc.numPages, Math.max(2, initialPageRef.current ?? 2)));
        const vp = sample.getViewport({ scale: 1 });
        setDefaultRatio(vp.height / vp.width);
        setPdf(doc);
      } catch (err) {
        console.error("pdf load failed", err);
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
      doc?.destroy();
    };
  }, [volume.pdfUrl, attempt]);

  // ---- Load / save annotations: device first, then the account ------------
  // Edits land in `items` at once and are saved on the device; ids not yet sent to the
  // account are kept in `dirty` (also saved), so nothing is lost offline or on a crash.
  const dirtyRef = useRef(new Set<string>());
  const cursorRef = useRef(0);
  const syncingRef = useRef(false);
  const syncAgainRef = useRef(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userRef = useRef(user);
  userRef.current = user;

  const persist = useCallback(() => {
    const u = userRef.current;
    if (!u) return;
    saveLocalAnnotations(u.id, volume.id, {
      items: itemsRef.current,
      cursor: cursorRef.current,
      dirty: [...dirtyRef.current],
    }).catch((err) => console.error("save failed", err));
  }, [volume.id]);

  const runSync = useCallback(async () => {
    if (!userRef.current) return;
    if (syncingRef.current) {
      syncAgainRef.current = true;
      return;
    }
    syncingRef.current = true;
    setSyncState("syncing");
    try {
      for (let round = 0; round < 50; round++) {
        const ids = [...dirtyRef.current].slice(0, 500);
        const sent = ids.map((id) => itemsRef.current[id]).filter(Boolean);
        const res = await syncAnnotations(volume.id, cursorRef.current, sent);
        // Only clear an id if it wasn't edited again while the request was in flight.
        for (const it of sent) {
          if (itemsRef.current[it.id]?.updatedAt === it.updatedAt) dirtyRef.current.delete(it.id);
        }
        cursorRef.current = res.cursor;
        if (res.items.length) {
          const remote = Object.fromEntries(res.items.map((i) => [i.id, i]));
          const merged = mergeAnnotations(itemsRef.current, remote);
          itemsRef.current = merged;
          setItems(merged);
        }
        if (!res.more && dirtyRef.current.size === 0) break;
        if (!res.more && ids.length === 0) break;
      }
      setSyncState(dirtyRef.current.size ? "offline" : "synced");
    } catch (err) {
      console.warn("annotation sync failed", err);
      setSyncState("offline");
    } finally {
      syncingRef.current = false;
      persist();
      if (syncAgainRef.current) {
        syncAgainRef.current = false;
        void runSync();
      }
    }
  }, [volume.id, persist]);

  const scheduleSync = useCallback(
    (delay = 1500) => {
      if (syncTimer.current) clearTimeout(syncTimer.current);
      syncTimer.current = setTimeout(() => void runSync(), delay);
    },
    [runSync]
  );

  useEffect(() => {
    setLoaded(false);
    setItems({});
    setUndoStack([]);
    setRedoStack([]);
    dirtyRef.current = new Set();
    cursorRef.current = 0;
    setSyncState("idle");
    if (!user) return;
    let cancelled = false;
    loadLocalAnnotations(user.id, volume.id).then((doc) => {
      if (cancelled) return;
      itemsRef.current = doc.items;
      setItems(doc.items);
      dirtyRef.current = new Set(doc.dirty);
      cursorRef.current = doc.cursor;
      setLoaded(true);
      void runSync();
    });
    return () => {
      cancelled = true;
    };
    // runSync is stable for a given volume.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, volume.id]);

  // Save on the device shortly after each change.
  useEffect(() => {
    if (!user || !loaded) return;
    const t = setTimeout(persist, 400);
    return () => clearTimeout(t);
  }, [items, user, loaded, persist]);

  // Retry when the connection comes back, when leaving the page, and every minute while unsent.
  useEffect(() => {
    if (!user) return;
    const onOnline = () => void runSync();
    const onHide = () => {
      if (document.visibilityState === "hidden" && dirtyRef.current.size) void runSync();
    };
    const iv = setInterval(() => {
      if (dirtyRef.current.size) void runSync();
    }, 60_000);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(iv);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onHide);
      if (syncTimer.current) clearTimeout(syncTimer.current);
    };
  }, [user, runSync]);

  // ---- Layout: width, initial page, current page ---------------------------
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollRoot(el);
    const ro = new ResizeObserver(() => setContainerWidth(el.clientWidth));
    ro.observe(el);
    setContainerWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const registerEl = useCallback((page: number, el: HTMLDivElement | null) => {
    if (el) pageEls.current.set(page, el);
    else pageEls.current.delete(page);
  }, []);

  const scrollToPage = useCallback((page: number, smooth = false) => {
    const el = pageEls.current.get(page);
    const root = scrollRef.current;
    if (!el || !root) return;
    root.scrollTo({ top: el.offsetTop - 8, behavior: smooth ? "smooth" : "auto" });
  }, []);

  useEffect(() => {
    if (!pdf || !pageWidth || didInitialScroll.current) return;
    didInitialScroll.current = true;
    const saved = Number(localStorage.getItem(storageKey)) || 1;
    const target = Math.min(numPages, Math.max(1, initialPage ?? saved));
    requestAnimationFrame(() => scrollToPage(target));
    setCurrentPage(target);
    // Pages before the target may turn out a little taller/shorter once drawn; settle on the target again.
    const root = scrollRef.current;
    const startTop = () => pageEls.current.get(target)?.offsetTop;
    const before = startTop();
    const t = setTimeout(() => {
      const el = pageEls.current.get(target);
      if (root && el && before !== undefined && Math.abs(root.scrollTop - (before - 8)) < 40) scrollToPage(target);
    }, 900);
    return () => clearTimeout(t);
  }, [pdf, pageWidth, numPages, initialPage, scrollToPage, storageKey]);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !numPages) return;
    let frame: number | null = null;
    const onScroll = () => {
      if (frame != null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const mark = root.scrollTop + root.clientHeight / 3;
        // Binary search over page offsets.
        let lo = 1;
        let hi = numPages;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          const el = pageEls.current.get(mid);
          if (el && el.offsetTop <= mark) lo = mid;
          else hi = mid - 1;
        }
        setCurrentPage(lo);
      });
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => root.removeEventListener("scroll", onScroll);
  }, [numPages]);

  // Remember the page (URL + this device) so a refresh or a later visit resumes there.
  useEffect(() => {
    if (!pdf) return;
    const t = setTimeout(() => {
      localStorage.setItem(storageKey, String(currentPage));
      const url = new URL(window.location.href);
      url.searchParams.set("page", String(currentPage));
      window.history.replaceState(null, "", url);
    }, 500);
    return () => clearTimeout(t);
  }, [currentPage, pdf, storageKey]);

  // Keep the reading position when zooming.
  const zoomAnchor = useRef<number | null>(null);
  function changeZoom(delta: number) {
    const root = scrollRef.current;
    if (root) zoomAnchor.current = root.scrollTop / Math.max(1, root.scrollHeight);
    setZoomIdx((z) => Math.max(0, Math.min(ZOOMS.length - 1, z + delta)));
  }
  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (root && zoomAnchor.current != null) {
      root.scrollTop = zoomAnchor.current * root.scrollHeight;
      root.scrollLeft = isRtl ? root.scrollWidth : 0;
      zoomAnchor.current = null;
    }
  }, [zoomIdx, isRtl]);

  const onRatio = useCallback((page: number, ratio: number) => {
    setRatios((prev) => (prev[page] === ratio ? prev : { ...prev, [page]: ratio }));
  }, []);

  // ---- Editing with undo / redo -------------------------------------------
  const applyEntries = useCallback(
    (entries: UndoEntry[]) => {
      const next = { ...itemsRef.current };
      for (const e of entries) {
        next[e.after.id] = e.after;
        dirtyRef.current.add(e.after.id);
      }
      itemsRef.current = next;
      setItems(next);
      scheduleSync();
    },
    [scheduleSync]
  );

  const commit = useCallback(
    (changed: AnnotationItem[]) => {
      if (!changed.length) return;
      const prev = itemsRef.current;
      const entries = changed.map((after) => ({ before: prev[after.id], after }));
      applyEntries(entries);
      setUndoStack((s) => [...s.slice(-99), entries]);
      setRedoStack([]);
    },
    [applyEntries]
  );

  const onAdd = useCallback((item: AnnotationItem) => commit([item]), [commit]);
  const onErase = useCallback(
    (ids: string[]) => {
      const now = Date.now();
      const cur = itemsRef.current;
      commit(ids.filter((id) => cur[id] && !cur[id].deleted).map((id) => ({ ...cur[id], deleted: true, updatedAt: now })));
    },
    [commit]
  );

  function undo() {
    const entries = undoStack[undoStack.length - 1];
    if (!entries) return;
    const now = Date.now();
    // Undo writes a newer version of each item, so a later sync keeps the undone state.
    const inverse = entries.map((e) => ({
      before: e.after,
      after: e.before ? { ...e.before, updatedAt: now } : { ...e.after, deleted: true, updatedAt: now },
    }));
    applyEntries(inverse);
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, entries]);
  }

  function redo() {
    const entries = redoStack[redoStack.length - 1];
    if (!entries) return;
    const now = Date.now();
    applyEntries(entries.map((e) => ({ before: e.before, after: { ...e.after, updatedAt: now } })));
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, entries]);
  }

  // ---- Shared layer (someone else's annotations, read-only) -------------------
  const showFlash = useCallback((msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash((m) => (m === msg ? null : m)), 2600);
  }, []);

  const openLayer = useCallback(
    async (token: string) => {
      try {
        const res = await fetch(`/api/shares/${token}`);
        if (!res.ok) {
          showFlash(res.status === 403 ? r.layerClassOnly : r.layerMissing);
          return;
        }
        const data = (await res.json()) as { share: PublicShare; items: AnnotationItem[] };
        setLayer({ share: data.share, items: data.items });
        setLayerVisible(true);
        if (!data.items.length) showFlash(r.layerEmpty);
        else if (data.share.pageFrom) scrollToPage(data.share.pageFrom);
      } catch {
        showFlash(r.loadFailed);
      }
    },
    [r, showFlash, scrollToPage]
  );

  // Open the shared link once the pages exist (so we can jump to its first page).
  const sharedOpened = useRef(false);
  useEffect(() => {
    if (!pdf || !initialShareToken || sharedOpened.current) return;
    sharedOpened.current = true;
    const t = setTimeout(() => void openLayer(initialShareToken), 300);
    return () => clearTimeout(t);
  }, [pdf, initialShareToken, openLayer]);

  // Tell a class member, once, that their teacher published annotations for this book.
  const classHintShown = useRef(false);
  useEffect(() => {
    if (!pdf || initialShareToken || classHintShown.current || classShares.length === 0) return;
    classHintShown.current = true;
    const t = setTimeout(() => showFlash(`${r.classLayers} (${classShares.length}) ☰`), 800);
    return () => clearTimeout(t);
  }, [pdf, initialShareToken, classShares.length, r, showFlash]);

  const layerByPage = useMemo(() => {
    const m = new Map<number, AnnotationItem[]>();
    for (const i of layer?.items ?? []) {
      if (i.deleted) continue;
      const arr = m.get(i.page);
      if (arr) arr.push(i);
      else m.set(i.page, [i]);
    }
    return m;
  }, [layer]);

  const onOpenLayerNote = useCallback((n: NoteItem) => setLayerNote(n), []);

  /** Copies shared items into my own annotations (new ids, so they're mine to edit). */
  function addFromLayer(items: AnnotationItem[]) {
    if (!user) {
      setLoginPrompt(true);
      return;
    }
    const now = Date.now();
    const copies = items.filter((i) => !i.deleted).map((i) => ({ ...i, id: newId(), updatedAt: now }));
    if (!copies.length) return;
    commit(copies);
    showFlash(r.added(copies.length));
  }

  // ---- Notes ----------------------------------------------------------------
  const onNoteTap = useCallback((page: number, x: number, y: number) => {
    setNoteDraft({ mode: "new", page, x, y, text: "" });
  }, []);
  const onOpenNote = useCallback((note: NoteItem) => {
    setNoteDraft({ mode: "edit", note, text: note.text });
  }, []);

  function saveNote() {
    if (!noteDraft) return;
    const text = noteDraft.text.trim();
    const now = Date.now();
    if (noteDraft.mode === "new") {
      if (text) {
        commit([{ id: newId(), kind: "note", page: noteDraft.page, x: noteDraft.x, y: noteDraft.y, text, color: NOTE_COLOR, updatedAt: now }]);
      }
      setTool("hand");
    } else if (text !== noteDraft.note.text) {
      commit([text ? { ...noteDraft.note, text, updatedAt: now } : { ...noteDraft.note, deleted: true, updatedAt: now }]);
    }
    setNoteDraft(null);
  }

  function deleteNote() {
    if (noteDraft?.mode === "edit") commit([{ ...noteDraft.note, deleted: true, updatedAt: Date.now() }]);
    setNoteDraft(null);
  }

  const notes = useMemo(
    () =>
      Object.values(items)
        .filter((i): i is NoteItem => i.kind === "note" && !i.deleted)
        .sort((a, b) => a.page - b.page || a.y - b.y),
    [items]
  );
  const markedPages = useMemo(() => {
    const s = new Set<number>();
    for (const i of Object.values(items)) if (!i.deleted) s.add(i.page);
    return [...s].sort((a, b) => a - b);
  }, [items]);

  // Items grouped by page, so each page only re-renders when its own marks change.
  const byPage = useMemo(() => {
    const m = new Map<number, AnnotationItem[]>();
    for (const i of Object.values(items)) {
      if (i.deleted) continue;
      const arr = m.get(i.page);
      if (arr) arr.push(i);
      else m.set(i.page, [i]);
    }
    return m;
  }, [items]);

  function pickTool(next: ReaderTool) {
    if (next !== "hand" && !user) {
      setLoginPrompt(true);
      return;
    }
    setTool(next);
    if (next !== "hand" && next !== "note" && !hintShown) setHintShown(true);
  }

  // Keyboard: Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z redo, Esc back to hand.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (e.key === "Escape") setTool("hand");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const activeColor = tool === "highlight" ? hlColor : penColor;
  const loginNext = `/books/${bookSlug}/read?v=${volume.id}&page=${currentPage}`;
  const toolButtons: Array<{ id: ReaderTool; label: string; icon: typeof Hand }> = [
    { id: "hand", label: r.hand, icon: Hand },
    { id: "pen", label: r.pen, icon: PenLine },
    { id: "highlight", label: r.highlight, icon: Highlighter },
    { id: "eraser", label: r.eraser, icon: Eraser },
    { id: "note", label: r.note, icon: StickyNote },
  ];

  return (
    <div className="fixed inset-0 flex flex-col bg-[var(--canvas)] text-[var(--text-main)]">
      {/* Top bar */}
      <header className="shrink-0 h-14 px-2 sm:px-4 flex items-center gap-2 border-b border-[var(--border-soft)] bg-[var(--surface)]">
        <Link
          href={`/books/${bookSlug}`}
          aria-label={r.back}
          className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--pill)] shrink-0"
        >
          <ArrowRight className={`w-5 h-5 ${isRtl ? "" : "rotate-180"}`} aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold truncate">{bookTitle}</p>
          {volumes.length > 1 && (
            <select
              aria-label={r.volume}
              value={volume.id}
              onChange={(e) => {
                window.location.href = `/books/${bookSlug}/read?v=${e.target.value}`;
              }}
              className="text-[11px] text-[var(--text-muted)] bg-transparent focus:outline-none cursor-pointer max-w-full"
            >
              {volumes.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
          )}
        </div>
        <button
          type="button"
          onClick={() => setGoTo(String(currentPage))}
          aria-label={r.goToPage}
          className="h-9 px-2 sm:px-3 rounded-xl riwaq-pill text-xs font-semibold tabular-nums shrink-0 cursor-pointer"
        >
          {numPages ? `${currentPage} / ${numPages}` : "…"}
        </button>
        <div className="flex items-center shrink-0">
          <button type="button" onClick={() => changeZoom(-1)} disabled={zoomIdx === 0} aria-label={r.zoomOut} className="w-8 sm:w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[var(--pill)] disabled:opacity-40 cursor-pointer">
            <ZoomOut className="w-[18px] h-[18px]" aria-hidden />
          </button>
          <button type="button" onClick={() => changeZoom(1)} disabled={zoomIdx === ZOOMS.length - 1} aria-label={r.zoomIn} className="w-8 sm:w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[var(--pill)] disabled:opacity-40 cursor-pointer">
            <ZoomIn className="w-[18px] h-[18px]" aria-hidden />
          </button>
        </div>
        {user && syncState !== "idle" && (
          <span
            className="w-8 h-9 flex items-center justify-center shrink-0"
            title={syncState === "synced" ? r.synced : syncState === "syncing" ? r.syncing : r.offline}
            aria-label={syncState === "synced" ? r.synced : syncState === "syncing" ? r.syncing : r.offline}
            role="status"
          >
            {syncState === "synced" ? (
              <Cloud className="w-[18px] h-[18px] text-emerald-600" aria-hidden />
            ) : syncState === "syncing" ? (
              <CloudUpload className="w-[18px] h-[18px] text-[var(--gold)] animate-pulse" aria-hidden />
            ) : (
              <CloudOff className="w-[18px] h-[18px] text-[var(--text-muted)]" aria-hidden />
            )}
          </span>
        )}
        {user && (
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label={r.share}
            title={r.share}
            className="w-9 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--pill)] shrink-0 cursor-pointer"
          >
            <Share2 className="w-[18px] h-[18px]" aria-hidden />
          </button>
        )}
        <button
          type="button"
          onClick={() => setNotesOpen(true)}
          aria-label={r.myNotes}
          className="relative w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--pill)] shrink-0 cursor-pointer"
        >
          <ListOrdered className="w-5 h-5" aria-hidden />
          {classShares.length > 0 && (
            <span className="absolute bottom-1.5 start-1.5 w-2 h-2 rounded-full bg-blue-600 ring-2 ring-[var(--surface)]" aria-hidden />
          )}
          {notes.length > 0 && (
            <span className="absolute top-1 end-1 min-w-4 h-4 px-1 rounded-full bg-[var(--gold)] text-white text-[10px] font-bold flex items-center justify-center">
              {notes.length}
            </span>
          )}
        </button>
      </header>

      {layer && (
        <div className="shrink-0 px-3 py-2 border-b border-blue-500/20 bg-blue-500/10 text-sm space-y-2 sm:space-y-0 sm:flex sm:items-center sm:gap-2">
          <div className="flex items-center gap-2 min-w-0 sm:flex-1">
            <Layers className="w-4 h-4 text-blue-600 shrink-0" aria-hidden />
            <span className="flex-1 min-w-0 truncate font-semibold">
              {layer.share.title || r.layerBy(layer.share.ownerName)}
              {layer.share.title && <span className="font-normal text-[var(--text-muted)]"> · {layer.share.ownerName}</span>}
            </span>
            <button type="button" onClick={() => setLayerVisible((v) => !v)} aria-label={layerVisible ? r.hideLayer : r.showLayer} title={layerVisible ? r.hideLayer : r.showLayer} className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-blue-500/15 shrink-0 cursor-pointer">
              {layerVisible ? <EyeOff className="w-4 h-4" aria-hidden /> : <Eye className="w-4 h-4" aria-hidden />}
            </button>
            <button type="button" onClick={() => setLayer(null)} aria-label={r.closeLayer} title={r.closeLayer} className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-blue-500/15 shrink-0 cursor-pointer sm:order-last">
              <X className="w-4 h-4" aria-hidden />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => addFromLayer(layerByPage.get(currentPage) ?? [])} disabled={!layerByPage.get(currentPage)?.length} className="flex-1 sm:flex-none h-8 px-3 rounded-lg text-xs font-semibold bg-white/70 dark:bg-white/10 disabled:opacity-40 cursor-pointer">
              {r.addThisPage}
            </button>
            <button type="button" onClick={() => addFromLayer(layer.items)} disabled={!layer.items.length} className="flex-1 sm:flex-none h-8 px-3 rounded-lg text-xs font-bold bg-blue-600 text-white disabled:opacity-40 cursor-pointer">
              {r.addAll}
            </button>
          </div>
        </div>
      )}
      {flash && (
        <div role="status" className="absolute top-16 inset-x-0 z-40 flex justify-center pointer-events-none">
          <span className="px-4 py-2 rounded-full bg-black/75 text-white text-xs font-semibold">{flash}</span>
        </div>
      )}

      {/* Pages */}
      <div ref={scrollRef} className="relative flex-1 overflow-auto overscroll-contain" dir="ltr" style={{ WebkitOverflowScrolling: "touch" }}>
        {loadError ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center" dir={isRtl ? "rtl" : "ltr"}>
            <p className="text-sm text-[var(--text-muted)] max-w-xs">{r.loadFailed}</p>
            <button type="button" onClick={() => setAttempt((a) => a + 1)} className="h-10 px-5 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold cursor-pointer">
              {r.retry}
            </button>
          </div>
        ) : !pdf ? (
          <div className="h-full flex flex-col items-center justify-center gap-3" dir={isRtl ? "rtl" : "ltr"}>
            <Loader2 className="w-7 h-7 animate-spin text-[var(--gold)]" aria-hidden />
            <p className="text-sm text-[var(--text-muted)]">
              {r.loading} {progress > 0 ? `${progress}%` : ""}
            </p>
          </div>
        ) : (
          <div className="py-2 space-y-2 pb-28" style={{ width: Math.max(pageWidth + 16, containerWidth), minWidth: "100%" }}>
            {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
              <PdfPage
                key={n}
                pdf={pdf}
                pageNumber={n}
                width={pageWidth}
                ratio={ratios[n] ?? defaultRatio}
                items={byPage.get(n) ?? EMPTY}
                layerItems={layerVisible ? (layerByPage.get(n) ?? EMPTY) : EMPTY}
                tool={tool}
                color={activeColor}
                scrollRoot={scrollRoot}
                onRatio={onRatio}
                onAdd={onAdd}
                onErase={onErase}
                onNoteTap={onNoteTap}
                onOpenNote={onOpenNote}
                onOpenLayerNote={onOpenLayerNote}
                registerEl={registerEl}
              />
            ))}
          </div>
        )}
      </div>

      {/* Bottom toolbar */}
      <div className="absolute inset-x-0 bottom-0 pointer-events-none flex flex-col items-center gap-2 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {hintShown && (tool === "pen" || tool === "highlight") && (
          <p className="pointer-events-none text-[11px] px-3 py-1 rounded-full bg-black/60 text-white">{r.twoFingers}</p>
        )}
        {(tool === "pen" || tool === "highlight") && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] shadow-lg" role="radiogroup" aria-label={r.colors}>
            {(tool === "pen" ? PEN_COLORS : HIGHLIGHT_COLORS).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={activeColor === c}
                aria-label={c}
                onClick={() => (tool === "pen" ? setPenColor(c) : setHlColor(c))}
                className={`w-7 h-7 rounded-full border-2 cursor-pointer ${activeColor === c ? "border-[var(--text-main)] scale-110" : "border-white"}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        )}
        <div className="pointer-events-auto flex items-center gap-0.5 p-1.5 rounded-2xl bg-[var(--surface)] border border-[var(--border-soft)] shadow-xl max-w-full overflow-x-auto">
          {toolButtons.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => pickTool(b.id)}
              aria-pressed={tool === b.id}
              aria-label={b.label}
              title={b.label}
              className={`w-10 h-11 sm:w-auto sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition cursor-pointer shrink-0 ${
                tool === b.id ? "bg-[var(--gold)] text-white" : "hover:bg-[var(--pill)]"
              }`}
            >
              <b.icon className="w-5 h-5" aria-hidden />
              <span className="hidden sm:inline text-xs font-semibold">{b.label}</span>
            </button>
          ))}
          <span className="w-px h-7 bg-[var(--border-soft)] mx-1 shrink-0" aria-hidden />
          <button type="button" onClick={undo} disabled={!undoStack.length} aria-label={r.undo} title={r.undo} className="w-10 h-11 rounded-xl flex items-center justify-center hover:bg-[var(--pill)] disabled:opacity-35 cursor-pointer shrink-0">
            <Undo2 className="w-5 h-5" aria-hidden />
          </button>
          <button type="button" onClick={redo} disabled={!redoStack.length} aria-label={r.redo} title={r.redo} className="w-10 h-11 rounded-xl flex items-center justify-center hover:bg-[var(--pill)] disabled:opacity-35 cursor-pointer shrink-0">
            <Redo2 className="w-5 h-5" aria-hidden />
          </button>
        </div>
      </div>

      {/* Go to page */}
      {goTo !== null && (
        <Sheet onClose={() => setGoTo(null)} label={r.goToPage}>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Math.round(Number(goTo));
              if (n >= 1 && n <= numPages) scrollToPage(n);
              setGoTo(null);
            }}
          >
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={numPages}
              value={goTo}
              onChange={(e) => setGoTo(e.target.value)}
              autoFocus
              className="flex-1 riwaq-pill rounded-2xl h-12 px-4 text-lg font-bold text-center focus:outline-none focus:border-[var(--gold)]"
            />
            <button className="h-12 px-6 rounded-2xl bg-[var(--navy)] text-white font-bold cursor-pointer">{r.go}</button>
          </form>
          {markedPages.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-[var(--text-muted)]">{r.pagesWithMarks(markedPages.length)}</p>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {markedPages.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      scrollToPage(p);
                      setGoTo(null);
                    }}
                    className="min-w-10 h-9 px-2 rounded-xl riwaq-pill text-xs font-semibold tabular-nums cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Sheet>
      )}

      {/* My notes */}
      {notesOpen && (
        <Sheet onClose={() => setNotesOpen(false)} label={r.myNotes} tall>
          {classShares.length + publishedShares.length > 0 && (
            <div className="space-y-1.5">
              {[
                { key: "class", label: r.classLayers, items: classShares },
                { key: "book", label: r.teachersLayers, items: publishedShares },
              ]
                .filter((g) => g.items.length > 0)
                .map((g) => (
                  <div key={g.key} className="space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--text-muted)]">{g.label}</p>
                    <ul className="space-y-1.5">
                      {g.items.map((sh) => (
                        <li key={sh.token}>
                          <button
                            type="button"
                            onClick={() => {
                              setNotesOpen(false);
                              void openLayer(sh.token);
                            }}
                            className="w-full text-start rounded-2xl p-3 border border-blue-500/30 bg-blue-500/5 hover:border-blue-500 cursor-pointer flex items-center gap-2"
                          >
                            <Layers className="w-4 h-4 text-blue-600 shrink-0" aria-hidden />
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold truncate">{sh.title || r.layerBy(sh.ownerName)}</span>
                              <span className="block text-[11px] text-[var(--text-muted)]">
                                {sh.ownerName}
                                {sh.className ? ` · ${sh.className}` : ""} · {r.pagesRange(sh.pageFrom, sh.pageTo)}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              <p className="text-xs font-semibold text-[var(--text-muted)] pt-2">{r.myNotes}</p>
            </div>
          )}
          {notes.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">{r.noNotes}</p>
          ) : (
            <ul className="space-y-2 overflow-y-auto max-h-[60dvh]">
              {notes.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setNotesOpen(false);
                      scrollToPage(n.page);
                      setNoteDraft({ mode: "edit", note: n, text: n.text });
                    }}
                    className="w-full text-start riwaq-pill-soft rounded-2xl p-3 hover:border-[var(--gold)] cursor-pointer"
                  >
                    <span className="block text-[11px] font-bold text-[var(--gold-dark)]">
                      {r.page} {n.page}
                    </span>
                    <span className="block text-sm leading-relaxed line-clamp-3 whitespace-pre-line">{n.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}

      {shareOpen && user && (
        <ShareSheet
          volumeId={volume.id}
          bookSlug={bookSlug}
          bookTitle={bookTitle}
          currentPage={currentPage}
          numPages={numPages}
          canPublish={canPublish}
          myClasses={myClasses}
          onClose={() => setShareOpen(false)}
        />
      )}

      {layerNote && (
        <Sheet onClose={() => setLayerNote(null)} label={`${r.sharedNote} — ${r.page} ${layerNote.page}`}>
          <p className="text-[15px] leading-relaxed whitespace-pre-line riwaq-pill-soft rounded-2xl p-3 max-h-[50dvh] overflow-y-auto">{layerNote.text}</p>
          <button
            type="button"
            onClick={() => {
              addFromLayer([layerNote]);
              setLayerNote(null);
            }}
            className="w-full h-11 rounded-2xl bg-blue-600 text-white text-sm font-bold cursor-pointer"
          >
            {r.addNoteToMine}
          </button>
        </Sheet>
      )}

      {/* Note editor */}
      {noteDraft && (
        <Sheet onClose={() => setNoteDraft(null)} label={`${r.note} — ${r.page} ${noteDraft.mode === "new" ? noteDraft.page : noteDraft.note.page}`}>
          <textarea
            value={noteDraft.text}
            onChange={(e) => setNoteDraft({ ...noteDraft, text: e.target.value })}
            placeholder={r.notePlaceholder}
            autoFocus
            rows={5}
            className="w-full riwaq-pill rounded-2xl p-3 text-[15px] leading-relaxed focus:outline-none focus:border-[var(--gold)] resize-y"
          />
          <div className="flex gap-2">
            <button type="button" onClick={saveNote} className="flex-1 h-11 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold cursor-pointer">
              {r.save}
            </button>
            {noteDraft.mode === "edit" && (
              <button type="button" onClick={deleteNote} aria-label={r.delete} className="h-11 px-4 rounded-2xl riwaq-pill text-red-600 inline-flex items-center gap-1.5 text-sm font-semibold cursor-pointer">
                <Trash2 className="w-4 h-4" aria-hidden />
                {r.delete}
              </button>
            )}
          </div>
        </Sheet>
      )}

      {/* Sign-in needed */}
      {loginPrompt && (
        <Sheet onClose={() => setLoginPrompt(false)} label={r.loginTitle}>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">{r.loginBody}</p>
          <div className="flex gap-2">
            <Link href={`/login?next=${encodeURIComponent(loginNext)}`} className="flex-1 h-11 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold flex items-center justify-center">
              {r.login}
            </Link>
            <Link href={`/register?next=${encodeURIComponent(loginNext)}`} className="flex-1 h-11 rounded-2xl riwaq-pill text-sm font-bold flex items-center justify-center">
              {r.register}
            </Link>
          </div>
        </Sheet>
      )}
    </div>
  );
}

const EMPTY: AnnotationItem[] = [];
