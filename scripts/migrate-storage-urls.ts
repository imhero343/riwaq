import "dotenv/config";
import fs from "fs";
import path from "path";
import { pool } from "../src/db";
import { FILE_HOST_BASE, fileHostUrl, OLD_FILE_HOST_BASES } from "../src/lib/hosted-files";

/**
 * Runs on every deploy (after the catalog sync): links to files that are now on the Riwaq file
 * server (listed in data/file-host.json) are moved off Vercel Blob in every text column.
 * Idempotent; links to files not copied yet stay on Blob.
 */

const BLOB_RE = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//;

async function main() {
  const listPath = path.resolve("data/file-host.json");
  if (!fs.existsSync(listPath)) {
    console.log("No data/file-host.json — skipping storage URL rewrite.");
    return;
  }
  const onServer = new Set<string>(JSON.parse(fs.readFileSync(listPath, "utf8")).paths ?? []);

  const { rows: cols } = await pool.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type IN ('text', 'character varying')`
  );
  let total = 0;
  // Links on an earlier address of the file server move to the current one.
  for (const c of cols) {
    for (const old of OLD_FILE_HOST_BASES) {
      const res = await pool.query(
        `UPDATE "${c.table_name}" SET "${c.column_name}" = $1 || substr("${c.column_name}", $2)
          WHERE "${c.column_name}" LIKE $3`,
        [FILE_HOST_BASE, old.length + 1, `${old}/%`]
      );
      total += res.rowCount ?? 0;
    }
  }
  for (const c of cols) {
    const t = `"${c.table_name}"`;
    const col = `"${c.column_name}"`;
    const { rows } = await pool.query<{ v: string }>(
      `SELECT DISTINCT ${col} AS v FROM ${t} WHERE ${col} LIKE '%.public.blob.vercel-storage.com/%'`
    );
    for (const { v } of rows) {
      if (!BLOB_RE.test(v)) continue;
      const key = decodeURIComponent(v.replace(BLOB_RE, ""));
      if (!onServer.has(key)) continue;
      const res = await pool.query(`UPDATE ${t} SET ${col} = $1 WHERE ${col} = $2`, [fileHostUrl(key), v]);
      total += res.rowCount ?? 0;
    }
  }
  console.log(`Storage links moved to the file server: ${total}.`);
}

main()
  .catch((err) => {
    console.error("Storage URL rewrite error:", err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
