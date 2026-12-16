"use client";

import { memo, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";
import { MessageSquareText, StickyNote } from "lucide-react";
import {
  HIGHLIGHT_WIDTH,
  PEN_WIDTH,
  distanceToStroke,
  newId,
  strokePath,
  type AnnotationItem,
  type NoteItem,
  type StrokeItem,
} from "@/lib/annotations";

export type ReaderTool = "hand" | "pen" | "highlight" | "eraser" | "note";

/** Largest canvas we draw (in device pixels); iOS Safari runs out of canvas memory above ~16M px in total. */
const MAX_CANVAS_PIXELS = 4_000_000;

interface Props {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  ratio: number;
  items: AnnotationItem[];
  /** A shared layer (someone else's annotations), shown under mine and read-only. */
  layerItems: AnnotationItem[];
  tool: ReaderTool;
  color: string;
  scrollRoot: HTMLElement | null;
  onRatio: (page: number, ratio: number) => void;
  onAdd: (item: AnnotationItem) => void;
  onErase: (ids: string[]) => void;
  onNoteTap: (page: number, x: number, y: number) => void;
  onOpenNote: (note: NoteItem) => void;
  onOpenLayerNote: (note: NoteItem) => void;
  registerEl: (page: number, el: HTMLDivElement | null) => void;
}

function PdfPageInner({
  pdf,
  pageNumber,
  width,
  ratio,
  items,
  layerItems,
  tool,
  color,
  scrollRoot,
  onRatio,
  onAdd,
  onErase,
  onNoteTap,
  onOpenNote,
  onOpenLayerNote,
  registerEl,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const [near, setNear] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [draft, setDraft] = useState<number[] | null>(null);
  const draftRef = useRef<number[] | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const twoFinger = useRef<{ x: number; y: number } | null>(null);
  const raf = useRef<number | null>(null);
  const height = width * ratio;

  // Render only pages near the screen; far pages give their canvas memory back.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: scrollRoot,
      rootMargin: "150% 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [scrollRoot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!near || width <= 0) {
      canvas.width = 0;
      canvas.height = 0;
      setRendered(false);
      return;
    }
    let task: RenderTask | null = null;
    let cancelled = false;
    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const r = base.height / base.width;
        if (Math.abs(r - ratio) > 0.002) onRatio(pageNumber, r);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        let scale = (width * dpr) / base.width;
        const pixels = base.width * scale * base.height * scale;
        if (pixels > MAX_CANVAS_PIXELS) scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
        const viewport = page.getViewport({ scale });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        task = page.render({ canvasContext: ctx, viewport });
        await task.promise;
        if (!cancelled) setRendered(true);
      } catch (err) {
        if ((err as { name?: string })?.name !== "RenderingCancelledException") console.warn("page render failed", err);
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
    // ratio intentionally left out: a corrected ratio only changes the box size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, width, pdf, pageNumber]);

  function toPage(e: React.PointerEvent): [number, number] {
    const rect = overlayRef.current!.getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.width];
  }

  function flushDraft() {
    if (raf.current != null) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = null;
      setDraft(draftRef.current ? [...draftRef.current] : null);
    });
  }

  function eraseAt(x: number, y: number) {
    const hit = items
      .filter((i): i is StrokeItem => i.kind === "stroke")
      .filter((s) => distanceToStroke(s.points, x, y) < Math.max(0.012, s.width))
      .map((s) => s.id);
    if (hit.length) onErase(hit);
  }

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (tool === "hand") return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some browsers refuse capture for synthetic or already-released pointers; drawing still works.
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2) {
      // Second finger: drop the stroke and scroll with two fingers instead.
      draftRef.current = null;
      setDraft(null);
      const pts = [...pointers.current.values()];
      twoFinger.current = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      return;
    }
    const [x, y] = toPage(e);
    if (tool === "note") {
      onNoteTap(pageNumber, x, y);
      return;
    }
    if (tool === "eraser") {
      eraseAt(x, y);
      return;
    }
    draftRef.current = [x, y];
    flushDraft();
  }

  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (twoFinger.current && pointers.current.size >= 2) {
      const pts = [...pointers.current.values()];
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      scrollRoot?.scrollBy(twoFinger.current.x - mid.x, twoFinger.current.y - mid.y);
      twoFinger.current = mid;
      return;
    }
    const [x, y] = toPage(e);
    if (tool === "eraser") {
      eraseAt(x, y);
      return;
    }
    const d = draftRef.current;
    if (!d) return;
    const lx = d[d.length - 2];
    const ly = d[d.length - 1];
    // Skip points closer than ~1 screen pixel to keep strokes light.
    if (Math.hypot(x - lx, y - ly) * width < 1.5) return;
    if (tool === "highlight") {
      // Highlighter keeps a steady line: follow x freely, ease y toward the start line.
      d.push(x, ly + (y - ly) * 0.35);
    } else d.push(x, y);
    flushDraft();
  }

  function onPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) twoFinger.current = null;
    if (pointers.current.size > 0) return;
    const d = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (!d || (tool !== "pen" && tool !== "highlight")) return;
    onAdd({
      id: newId(),
      kind: "stroke",
      page: pageNumber,
      tool,
      color,
      width: tool === "highlight" ? HIGHLIGHT_WIDTH : PEN_WIDTH,
      points: d.map((v) => Math.round(v * 10000) / 10000),
      updatedAt: Date.now(),
    });
  }

  const strokes = items.filter((i): i is StrokeItem => i.kind === "stroke");
  const notes = items.filter((i): i is NoteItem => i.kind === "note");
  const layerStrokes = layerItems.filter((i): i is StrokeItem => i.kind === "stroke");
  const layerNotes = layerItems.filter((i): i is NoteItem => i.kind === "note");
  const drawing = tool !== "hand";

  return (
    <div
      ref={(el) => {
        wrapRef.current = el;
        registerEl(pageNumber, el);
      }}
      data-page={pageNumber}
      className="relative mx-auto bg-white shadow-sm select-none"
      style={{ width, height }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" aria-hidden />
      {!rendered && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-neutral-400">{pageNumber}</div>
      )}
      <svg
        ref={overlayRef}
        viewBox={`0 0 1 ${ratio}`}
        className="absolute inset-0 w-full h-full"
        style={{ touchAction: drawing ? "none" : "auto", pointerEvents: drawing ? "auto" : "none", cursor: drawing ? "crosshair" : "default" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {layerStrokes.length > 0 && (
          <g style={{ mixBlendMode: "multiply" }} opacity={0.9}>
            {layerStrokes.map((st) => (
              <path
                key={`l-${st.id}`}
                d={strokePath(st.points)}
                stroke={st.color}
                strokeWidth={st.width}
                strokeOpacity={st.tool === "highlight" ? 0.45 : 1}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </g>
        )}
        <g style={{ mixBlendMode: "multiply" }}>
          {strokes
            .filter((s) => s.tool === "highlight")
            .map((s) => (
              <path key={s.id} d={strokePath(s.points)} stroke={s.color} strokeWidth={s.width} strokeOpacity={0.45} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ))}
          {draft && tool === "highlight" && (
            <path d={strokePath(draft)} stroke={color} strokeWidth={HIGHLIGHT_WIDTH} strokeOpacity={0.45} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </g>
        {strokes
          .filter((s) => s.tool === "pen")
          .map((s) => (
            <path key={s.id} d={strokePath(s.points)} stroke={s.color} strokeWidth={s.width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        {draft && tool === "pen" && (
          <path d={strokePath(draft)} stroke={color} strokeWidth={PEN_WIDTH} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
      {layerNotes.map((n) => (
        <button
          key={`l-${n.id}`}
          type="button"
          onClick={() => onOpenLayerNote(n)}
          title={n.text}
          aria-label={n.text.slice(0, 60) || "ملاحظة مشاركة"}
          className="absolute w-8 h-8 rounded-full flex items-center justify-center shadow-md border-2 border-white cursor-pointer bg-blue-600"
          style={{ left: n.x * width, top: n.y * width, transform: "translate(-50%, -50%)" }}
        >
          <MessageSquareText className="w-4 h-4 text-white" aria-hidden />
        </button>
      ))}
      {notes.map((n) => (
        <button
          key={n.id}
          type="button"
          onClick={() => onOpenNote(n)}
          title={n.text}
          aria-label={n.text.slice(0, 60) || "ملاحظة"}
          className="absolute w-8 h-8 rounded-full flex items-center justify-center shadow-md border-2 border-white cursor-pointer"
          style={{ left: n.x * width, top: n.y * width, backgroundColor: n.color, transform: "translate(-50%, -50%)" }}
        >
          <StickyNote className="w-4 h-4 text-white" aria-hidden />
        </button>
      ))}
    </div>
  );
}

export const PdfPage = memo(PdfPageInner);
