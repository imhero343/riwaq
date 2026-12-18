/**
 * Builds index-only study packages from the hand-checked tables of contents
 * in data/book-indexes/<slug>.txt.
 *
 * An index-only package has chapters and topics with page ranges but no
 * commentary or questions: it gives lectures (video/audio) something to hang
 * on, and a real study package can later replace it in place (same keys).
 *
 * File format (one item per line, blank lines and lines starting with # ignored):
 *   overview: <one paragraph about the book>          (optional)
 *   vol <n> offset <k> pages <p> [last <q>]
 *       printed page + k = PDF page; p = PDF page count; q = last PDF page of
 *       the text itself (before indexes / back matter), defaults to p
 *   offset <k>                      the offset changes from this line on (scans with
 *                                   unnumbered plates or missing pages)
 *   = <chapter title> | <printed page>
 *   - <topic title> | <printed page>
 * A chapter with no topics gets one topic covering its whole range.
 *
 * usage: npx tsx scripts/build-index-packages.ts [slug]
 */
import fs from "fs";
import path from "path";

type Item = { kind: "ch" | "tp"; title: string; vol: number; page: number };

const SRC = path.resolve("data/book-indexes");
const OUT = path.resolve("data/study-packages");

function parse(slug: string, text: string) {
  let overview: string | null = null;
  const vols = new Map<number, { offset: number; pages: number; last: number }>();
  let vol = 0;
  const items: Item[] = [];
  text.split("\n").forEach((raw, i) => {
    const line = raw.trim();
    const where = `${slug}.txt:${i + 1}`;
    if (!line || line.startsWith("#")) return;
    if (line.startsWith("overview:")) {
      overview = line.slice(9).trim();
      return;
    }
    const v = line.match(/^vol\s+(\d+)\s+offset\s+(-?\d+)\s+pages\s+(\d+)(?:\s+last\s+(\d+))?$/);
    if (v) {
      vol = Number(v[1]);
      vols.set(vol, { offset: Number(v[2]), pages: Number(v[3]), last: Number(v[4] ?? v[3]) });
      return;
    }
    // "offset <k>" inside a volume: the scan's page offset changes from here on.
    const o = line.match(/^offset\s+(-?\d+)$/);
    if (o) {
      if (!vol) throw new Error(`${where}: "offset" before any "vol" line`);
      vols.get(vol)!.offset = Number(o[1]);
      return;
    }
    const m = line.match(/^([=-])\s*(.+?)\s*\|\s*(\d+)$/);
    if (!m) throw new Error(`${where}: cannot read "${line}"`);
    if (!vol) throw new Error(`${where}: item before any "vol" line`);
    const { offset, pages } = vols.get(vol)!;
    const page = Number(m[3]) + offset;
    if (page < 1 || page > pages) throw new Error(`${where}: page ${page} outside volume ${vol} (1..${pages})`);
    items.push({ kind: m[1] === "=" ? "ch" : "tp", title: m[2], vol, page });
  });
  return { overview, vols, items };
}

function build(slug: string) {
  const text = fs.readFileSync(path.join(SRC, `${slug}.txt`), "utf8");
  const { overview, vols, items } = parse(slug, text);
  if (!items.length || items[0].kind !== "ch") throw new Error(`${slug}: must start with a chapter (=)`);

  // Each item runs until the page before the next item of the same volume.
  const endOf = (i: number) => {
    const it = items[i];
    const next = items.slice(i + 1).find((x) => x.vol === it.vol);
    return next ? Math.max(it.page, next.page - 1) : vols.get(it.vol)!.last;
  };
  for (let i = 1; i < items.length; i++) {
    const a = items[i - 1], b = items[i];
    if (a.vol === b.vol && b.page < a.page) {
      throw new Error(`${slug}: "${b.title}" (p${b.page}) comes before "${a.title}" (p${a.page})`);
    }
  }

  const chapters: Array<Record<string, unknown>> = [];
  items.forEach((it, i) => {
    if (it.kind === "ch") {
      chapters.push({ volume_number: it.vol, title: it.title, page_start: it.page, topics: [], _i: i });
      return;
    }
    const ch = chapters[chapters.length - 1];
    if (ch.volume_number !== it.vol) throw new Error(`${slug}: topic "${it.title}" is in another volume than its chapter`);
    const topics = ch.topics as Array<Record<string, unknown>>;
    // Chapter opens with pages before its first listed topic:
    // give that opening its own topic so lectures on it have a home.
    if (topics.length === 0 && it.page > (ch.page_start as number)) {
      topics.push({ title: ch.title, page_start: ch.page_start, page_end: it.page - 1 });
    }
    topics.push({ title: it.title, page_start: it.page, page_end: endOf(i) });
  });
  for (const ch of chapters) {
    const i = ch._i as number;
    delete ch._i;
    if ((ch.topics as unknown[]).length === 0) {
      // Runs to the next chapter (or the end of the volume).
      const next = items.slice(i + 1).find((x) => x.kind === "ch" && x.vol === items[i].vol);
      const end = next ? Math.max(items[i].page, next.page - 1) : vols.get(items[i].vol)!.last;
      ch.topics = [{ title: ch.title, page_start: ch.page_start, page_end: end }];
    }
  }

  return {
    schema_version: "riwaq-study-v1",
    language: "ar",
    index_only: true,
    ...(overview ? { overview } : {}),
    chapters,
  };
}

function hasRealContent(file: string) {
  if (!fs.existsSync(file)) return false;
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  if (pkg.index_only) return false;
  return (pkg.chapters ?? []).some((c: { topics?: Array<{ explanation?: string }> }) =>
    (c.topics ?? []).some((t) => (t.explanation ?? "").trim())
  );
}

const only = process.argv[2];
const slugs = fs
  .readdirSync(SRC)
  .filter((f) => f.endsWith(".txt"))
  .map((f) => f.replace(/\.txt$/, ""))
  .filter((s) => !only || s === only)
  .sort();

for (const slug of slugs) {
  const out = path.join(OUT, `${slug}.json`);
  if (hasRealContent(out)) {
    console.log(`  – ${slug}: has a full study package, index left alone`);
    continue;
  }
  const pkg = build(slug);
  const json = JSON.stringify(pkg, null, 2) + "\n";
  if (fs.existsSync(out) && fs.readFileSync(out, "utf8") === json) continue;
  fs.writeFileSync(out, json);
  const topics = pkg.chapters.reduce((n, c) => n + (c.topics as unknown[]).length, 0);
  console.log(`  ✓ ${slug}: ${pkg.chapters.length} chapters, ${topics} topics`);
}
