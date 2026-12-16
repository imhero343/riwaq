/**
 * PDF annotations (pen, highlighter, notes) — data model and on-device storage.
 *
 * Coordinates are relative to the page WIDTH (x and y both divided by the page's width),
 * so drawings stay in place at any zoom and on any screen size.
 * Every item has an id and updatedAt, and deletions are kept as tombstones (`deleted`),
 * so two devices can later be merged item by item (phase 3: sync with the account).
 */

export type AnnotationTool = "pen" | "highlight";

export interface StrokeItem {
  id: string;
  kind: "stroke";
  page: number;
  tool: AnnotationTool;
  color: string;
  width: number; // relative to page width
  points: number[]; // [x0, y0, x1, y1, …] relative to page width
  updatedAt: number;
  deleted?: boolean;
}

export interface NoteItem {
  id: string;
  kind: "note";
  page: number;
  x: number;
  y: number;
  text: string;
  color: string;
  updatedAt: number;
  deleted?: boolean;
}

export type AnnotationItem = StrokeItem | NoteItem;
export type AnnotationMap = Record<string, AnnotationItem>;

export const PEN_COLORS = ["#1F2937", "#C0392B", "#1D4ED8", "#047857"];
export const HIGHLIGHT_COLORS = ["#FDE047", "#86EFAC", "#7DD3FC", "#F9A8D4"];
export const NOTE_COLOR = "#D97706";

export const PEN_WIDTH = 0.0035;
export const HIGHLIGHT_WIDTH = 0.02;

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Merge two maps item by item: the most recent edit of each item wins (deletions included). */
export function mergeAnnotations(a: AnnotationMap, b: AnnotationMap): AnnotationMap {
  const out: AnnotationMap = { ...a };
  for (const [id, item] of Object.entries(b)) {
    const cur = out[id];
    if (!cur || item.updatedAt > cur.updatedAt) out[id] = item;
  }
  return out;
}

/** Live (not deleted) items of one page. */
export function itemsForPage(map: AnnotationMap, page: number): AnnotationItem[] {
  return Object.values(map).filter((i) => i.page === page && !i.deleted);
}

/** Smooth SVG path through the points (quadratic curves between midpoints). */
export function strokePath(points: number[]): string {
  const n = points.length / 2;
  if (n === 0) return "";
  if (n === 1) {
    const [x, y] = points;
    return `M${x} ${y}L${x + 0.0001} ${y}`;
  }
  let d = `M${points[0]} ${points[1]}`;
  for (let i = 1; i < n - 1; i++) {
    const x = points[i * 2];
    const y = points[i * 2 + 1];
    const mx = (x + points[i * 2 + 2]) / 2;
    const my = (y + points[i * 2 + 3]) / 2;
    d += `Q${x} ${y} ${mx} ${my}`;
  }
  d += `L${points[(n - 1) * 2]} ${points[(n - 1) * 2 + 1]}`;
  return d;
}

/** Distance from point (px, py) to the nearest segment of a stroke. */
export function distanceToStroke(points: number[], px: number, py: number): number {
  let best = Infinity;
  const n = points.length / 2;
  if (n === 1) return Math.hypot(points[0] - px, points[1] - py);
  for (let i = 0; i < n - 1; i++) {
    const x1 = points[i * 2];
    const y1 = points[i * 2 + 1];
    const x2 = points[i * 2 + 2];
    const y2 = points[i * 2 + 3];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)));
  }
  return best;
}

// ---------------------------------------------------------------------------
// On-device storage (IndexedDB): one record per (user, book volume).

const DB_NAME = "riwaq-annotations";
const STORE = "docs";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function docKey(userId: number, volumeId: number) {
  return `${userId}:${volumeId}`;
}

/** What a device keeps per (user, volume): the items, the sync cursor, and ids not yet sent. */
export interface LocalAnnotationDoc {
  items: AnnotationMap;
  cursor: number;
  dirty: string[];
}

export async function loadLocalAnnotations(userId: number, volumeId: number): Promise<LocalAnnotationDoc> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(docKey(userId, volumeId));
      req.onsuccess = () => {
        const r = req.result as Partial<LocalAnnotationDoc> | undefined;
        const items = r?.items ?? {};
        // Records saved before sync existed have no cursor: treat all their items as unsent.
        const dirty = r?.dirty ?? (r && r.cursor === undefined ? Object.keys(items) : []);
        resolve({ items, cursor: r?.cursor ?? 0, dirty });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return { items: {}, cursor: 0, dirty: [] };
  }
}

export async function saveLocalAnnotations(userId: number, volumeId: number, doc: LocalAnnotationDoc): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ ...doc, savedAt: Date.now() }, docKey(userId, volumeId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface SyncResult {
  items: AnnotationItem[];
  cursor: number;
  more: boolean;
}

/** Sends changed items and returns what changed on the server since `since`. */
export async function syncAnnotations(volumeId: number, since: number, items: AnnotationItem[]): Promise<SyncResult> {
  const res = await fetch("/api/annotations/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ volumeId, since, items }),
    keepalive: items.length < 50,
  });
  if (!res.ok) throw Object.assign(new Error(`sync ${res.status}`), { status: res.status });
  return res.json();
}
