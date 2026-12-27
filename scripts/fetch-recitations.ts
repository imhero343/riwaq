/**
 * Copies the recitations of every verse cited in the lessons to our file server, so
 * the site does not depend on everyayah.com. Only missing files are downloaded.
 *
 *   npx tsx scripts/fetch-recitations.ts <folder>    (run on the VPS by deploy.sh)
 *   npx tsx scripts/fetch-recitations.ts --list      prints "<reciter>/<verse>" lines
 *
 * To remove them all: delete the folder and this step in deploy.sh; the site then
 * plays from everyayah.com again.
 */
import fs from "fs";
import path from "path";
import { RECITERS, splitAyat } from "../src/lib/recitation";

const PACKAGES = path.resolve("data/study-packages");
const PARALLEL = 6;

const verses = new Set<string>();
for (const f of fs.readdirSync(PACKAGES).filter((x) => x.endsWith(".json")))
  for (const part of splitAyat(fs.readFileSync(path.join(PACKAGES, f), "utf8")))
    if ("ayah" in part) verses.add(part.ayah.key);
const wanted = RECITERS.flatMap((r) => [...verses].sort().map((v) => `${r.id}/${v}`));

/** An MP3 starts with an ID3 tag or a frame header; an error page does not. */
const isMp3 = (b: Buffer) => b.length > 2000 && (b.toString("latin1", 0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));

async function main(dir: string) {
  const missing = wanted.filter((w) => !fs.existsSync(path.join(dir, `${w}.mp3`)));
  for (const r of RECITERS) fs.mkdirSync(path.join(dir, r.id), { recursive: true });
  const failed: string[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < missing.length) {
        const w = missing[next++];
        try {
          const res = await fetch(`https://everyayah.com/data/${w}.mp3`, { signal: AbortSignal.timeout(60_000) });
          const body = Buffer.from(await res.arrayBuffer());
          if (!res.ok || !isMp3(body)) throw new Error(`HTTP ${res.status}, ${body.length} bytes`);
          const file = path.join(dir, `${w}.mp3`);
          fs.writeFileSync(`${file}.tmp`, body);
          fs.renameSync(`${file}.tmp`, file);
        } catch (e) {
          failed.push(`${w}: ${(e as Error).message}`);
        }
      }
    })
  );
  console.log(`Recitations: ${wanted.length} files, ${missing.length - failed.length} downloaded, ${failed.length} failed.`);
  failed.slice(0, 10).forEach((f) => console.log("  ! " + f));
  if (failed.length) process.exitCode = 1;
}

const arg = process.argv[2];
if (arg === "--list") console.log(wanted.join("\n"));
else if (arg) void main(path.resolve(arg));
else throw new Error("usage: fetch-recitations.ts <folder> | --list");
