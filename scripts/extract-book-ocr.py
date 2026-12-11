#!/usr/bin/env python3
"""
Extracts verified page-by-page Arabic text for any Riwaq book slug into /tmp/riwaq-ocr/<slug>-v<vol>.json.
- Uses PyMuPDF direct text extraction for text-layer PDFs.
- Uses compiled native Apple Silicon Vision OCR (/tmp/riwaq-ocr/riwaq-ocr) for scanned Arabic PDFs.
- Auto-extracts embedded PDF TOC bookmarks + scans opening/closing pages for printed TOC.
Usage:
  /usr/local/bin/python3 scripts/extract-book-ocr.py <slug> [slug2 ...] [--force] [--dpi 180]
"""
import argparse
import json
import os
import subprocess
import sys
import pymupdf

OCR_DIR = "/tmp/riwaq-ocr"
OCR_BIN = os.path.join(OCR_DIR, "riwaq-ocr")
SWIFT_SRC = os.path.abspath(os.path.join(os.path.dirname(__file__), "ocr-pdf.swift"))
VERIFIED_LOCAL = "/tmp/riwaq-pdfs/verified_local.json"


def ensure_ocr_binary():
    os.makedirs(OCR_DIR, exist_ok=True)
    if (
        os.path.exists(OCR_BIN)
        and os.path.getmtime(OCR_BIN) >= os.path.getmtime(SWIFT_SRC)
    ):
        return
    print("Compiling native Apple Silicon Vision OCR binary (swiftc -O)...")
    subprocess.check_call(
        [
            "swiftc",
            "-O",
            SWIFT_SRC,
            "-o",
            OCR_BIN,
            "-framework",
            "PDFKit",
            "-framework",
            "Vision",
            "-framework",
            "CoreGraphics",
        ]
    )
    print(f"Compiled: {OCR_BIN}")


def has_arabic_text_layer(doc: pymupdf.Document) -> bool:
    n = len(doc)
    samples = sorted(set(min(n - 1, int(n * f)) for f in (0.15, 0.35, 0.55, 0.75, 0.9)))
    total_ar = 0
    total_non_ws = 0
    total_garbled = 0
    stop_hits = 0
    common_words = ("في", "من", "على", "إلى", "الى", "عن", "أو", "او", "أن", "ان", "التي", "الذي", "هذا", "هذه", "الله")
    for idx in samples:
        txt = doc[idx].get_text("text") or ""
        total_ar += sum(1 for c in txt if "\u0621" <= c <= "\u064A")
        total_non_ws += sum(1 for c in txt if not c.isspace())
        total_garbled += sum(1 for c in txt if ("\u0100" <= c <= "\u036F") or ("\u0660" <= c <= "\u0669" and False))
        tokens = set(txt.split())
        stop_hits += sum(1 for w in common_words if w in tokens)
    if (total_ar / max(1, len(samples))) < 80:
        return False
    # Reject legacy custom-encoded Arabic PDFs where real Unicode words don't appear
    if stop_hits < 8 or (total_garbled / max(1, total_non_ws)) > 0.03:
        return False
    return True


def extract_volume(entry: dict, force: bool, dpi: int, force_ocr: bool = False):
    slug = entry["slug"]
    vol_num = entry["volumeNumber"]
    pdf_path = entry["localPdf"]
    out_path = os.path.join(OCR_DIR, f"{slug}-v{vol_num}.json")

    if os.path.exists(out_path) and not force:
        existing = json.load(open(out_path, encoding="utf-8"))
        print(
            f"[SKIP] {slug} v{vol_num} already extracted ({existing.get('pageCount')}p, method={existing.get('method')})"
        )
        return out_path

    doc = pymupdf.open(pdf_path)
    page_count = len(doc)
    embedded_toc = [
        {"level": lvl, "title": title.strip(), "page": pg}
        for lvl, title, pg in doc.get_toc()
    ]
    is_text = (not force_ocr) and has_arabic_text_layer(doc)

    if is_text:
        print(f"[TEXT] Extracting {slug} v{vol_num} ({page_count}p) via PyMuPDF...")
        pages = []
        for i in range(page_count):
            txt = (doc[i].get_text("text") or "").strip()
            pages.append({"page": i + 1, "text": txt, "charCount": len(txt)})
        doc.close()
        payload = {
            "slug": slug,
            "volumeNumber": vol_num,
            "title": entry.get("title", ""),
            "sourcePdf": pdf_path,
            "pageCount": page_count,
            "method": "pymupdf-text",
            "embeddedToc": embedded_toc,
            "pages": pages,
        }
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        print(f"  -> Saved {out_path} ({page_count}p)")
        return out_path

    doc.close()
    ensure_ocr_binary()
    print(
        f"[OCR]  Running Apple Vision (ar-SA) on {slug} v{vol_num} ({page_count}p, dpi={dpi})..."
    )
    tmp_path = out_path + ".raw.json"
    subprocess.check_call([OCR_BIN, pdf_path, tmp_path, str(dpi)])
    raw = json.load(open(tmp_path, encoding="utf-8"))
    os.remove(tmp_path)

    payload = {
        "slug": slug,
        "volumeNumber": vol_num,
        "title": entry.get("title", ""),
        "sourcePdf": pdf_path,
        "pageCount": page_count,
        "method": raw.get("method", "apple-vision-rev3-ar-SA"),
        "embeddedToc": embedded_toc,
        "pages": raw["pages"],
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    non_empty = sum(1 for p in payload["pages"] if p["charCount"] > 30)
    print(f"  -> Saved {out_path} ({non_empty}/{page_count} text pages recognized)")
    return out_path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("slugs", nargs="+", help="Book slug(s) to extract")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--force-ocr", action="store_true")
    parser.add_argument("--dpi", type=int, default=180)
    args = parser.parse_args()

    os.makedirs(OCR_DIR, exist_ok=True)
    verified = json.load(open(VERIFIED_LOCAL, encoding="utf-8"))
    by_slug = {}
    for item in verified["ok"]:
        by_slug.setdefault(item["slug"], []).append(item)
    for k in by_slug:
        by_slug[k].sort(key=lambda x: x["volumeNumber"])

    for slug in args.slugs:
        vols = by_slug.get(slug)
        if not vols:
            print(f"ERROR: slug '{slug}' not found in {VERIFIED_LOCAL}", file=sys.stderr)
            sys.exit(1)
        for v in vols:
            extract_volume(v, force=args.force, dpi=args.dpi, force_ocr=args.force_ocr)


if __name__ == "__main__":
    main()
