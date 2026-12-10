#!/usr/bin/env python3
"""
Helper to inspect extracted OCR/text JSON in /tmp/riwaq-ocr/<slug>-v<vol>.json:
  --toc        Print embedded TOC + opening/closing pages (where Arabic book TOCs live)
  --pages A-B  Print full OCR text of pages A through B (1-indexed)
  --find STR   Search for Arabic phrase across all pages of the volume
  --headings   Show short heading-like lines per page to map chapters cleanly
"""
import argparse
import json
import sys


def main():
    p = argparse.ArgumentParser()
    p.add_argument("slug")
    p.add_argument("--vol", type=int, default=1)
    p.add_argument("--toc", action="store_true")
    p.add_argument("--pages", type=str, help="e.g. 10-25")
    p.add_argument("--find", type=str)
    p.add_argument("--headings", action="store_true")
    args = p.parse_args()

    path = f"/tmp/riwaq-ocr/{args.slug}-v{args.vol}.json"
    data = json.load(open(path, encoding="utf-8"))
    pages = data["pages"]
    print(f"=== {args.slug} v{args.vol} ({data['pageCount']}p, method={data['method']}) ===")

    if args.toc:
        emb = data.get("embeddedToc") or []
        if emb:
            print(f"\n--- Embedded PDF TOC ({len(emb)} entries) ---")
            for e in emb[:120]:
                print(f"  p.{e['page']:>4}  {'  '*(e['level']-1)}{e['title']}")
        print("\n--- Opening pages (1..12) ---")
        for pg in pages[:12]:
            if pg["charCount"] > 15:
                print(f"\n[PDF p.{pg['page']}]\n{pg['text']}")
        print("\n--- Closing pages (last 14 pages — Arabic TOCs are usually here!) ---")
        for pg in pages[-14:]:
            if pg["charCount"] > 15:
                print(f"\n[PDF p.{pg['page']}]\n{pg['text']}")

    if args.pages:
        a, b = [int(x) for x in args.pages.split("-")]
        for pg in pages:
            if a <= pg["page"] <= b:
                print(f"\n=== [PDF p.{pg['page']}] ===")
                print(pg["text"])

    if args.find:
        q = args.find.strip()
        hits = 0
        for pg in pages:
            if q in pg["text"]:
                hits += 1
                lines = [ln for ln in pg["text"].splitlines() if q in ln]
                print(f"  p.{pg['page']:>4}: {lines[0][:100]}")
        print(f"Total hits: {hits}")

    if args.headings:
        for pg in pages:
            lines = [ln.strip() for ln in pg["text"].splitlines() if ln.strip()]
            short = [ln for ln in lines[:4] if 4 <= len(ln) <= 70]
            if short:
                print(f"p.{pg['page']:>4} | {' // '.join(short[:2])}")


if __name__ == "__main__":
    main()
