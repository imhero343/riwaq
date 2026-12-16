// Copies the pdf.js worker, CMaps and standard fonts into public/pdfjs so the
// in-site book reader can load them from our own origin (runs after npm install).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "node_modules", "pdfjs-dist");
const dest = path.join(root, "public", "pdfjs");

if (!fs.existsSync(src)) {
  console.log("[pdfjs] pdfjs-dist not installed; skipping.");
  process.exit(0);
}
fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
fs.copyFileSync(path.join(src, "legacy", "build", "pdf.worker.min.mjs"), path.join(dest, "pdf.worker.min.mjs"));
fs.cpSync(path.join(src, "cmaps"), path.join(dest, "cmaps"), { recursive: true });
fs.cpSync(path.join(src, "standard_fonts"), path.join(dest, "standard_fonts"), { recursive: true });
console.log("[pdfjs] copied worker, cmaps and fonts to public/pdfjs");
