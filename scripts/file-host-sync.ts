import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileHostUrl } from "../src/lib/hosted-files";

/**
 * Run locally after copying files to the file server (rsync to /srv/riwaq-files):
 *  - lists what is on the server (over ssh, host alias "riwaq-vps"),
 *  - records it in data/file-host.json (read on deploy by scripts/migrate-storage-urls.ts),
 *  - points data/hawza-pdf-manifest.json at the server for those files.
 *
 * Usage: npx tsx scripts/file-host-sync.ts
 */

const BLOB_RE = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//;
const ROOT = "/srv/riwaq-files";

const listing = execFileSync("ssh", ["-o", "BatchMode=yes", "riwaq-vps", `cd ${ROOT} && find . -type f -printf '%P\\t%s\\n'`], {
  encoding: "utf8",
});
const onServer = new Map<string, number>();
for (const line of listing.trim().split("\n")) {
  const [key, size] = line.split("\t");
  if (key) onServer.set(key, Number(size));
}

const manifestPath = path.resolve("data/hawza-pdf-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Record<
  string,
  { coverUrl: string | null; volumes: Array<{ pdfUrl: string; pdfSizeBytes: number }> }
>;

let moved = 0;
const problems: string[] = [];
const toServer = (url: string, expectedSize?: number): string => {
  if (!BLOB_RE.test(url)) return url;
  const key = decodeURIComponent(url.replace(BLOB_RE, ""));
  const size = onServer.get(key);
  if (size == null) return url;
  if (expectedSize != null && size !== expectedSize) {
    problems.push(`${key}: size ${size} on server, ${expectedSize} expected`);
    return url;
  }
  moved++;
  return fileHostUrl(key);
};
for (const entry of Object.values(manifest)) {
  if (entry.coverUrl) entry.coverUrl = toServer(entry.coverUrl);
  for (const v of entry.volumes) v.pdfUrl = toServer(v.pdfUrl, v.pdfSizeBytes);
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
fs.writeFileSync(
  path.resolve("data/file-host.json"),
  JSON.stringify({ base: fileHostUrl("").replace(/\/$/, ""), paths: [...onServer.keys()].sort() }, null, 2) + "\n"
);

const stillOnBlob = Object.values(manifest).flatMap((e) =>
  [e.coverUrl, ...e.volumes.map((v) => v.pdfUrl)].filter((u): u is string => Boolean(u) && BLOB_RE.test(u!))
);
console.log(`On the file server: ${onServer.size} files. Manifest links moved now: ${moved}. Still on Blob: ${stillOnBlob.length}.`);
if (problems.length) console.log("SIZE MISMATCH (left on Blob):\n" + problems.join("\n"));
