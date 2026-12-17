import { execSync } from "child_process";

/**
 * Runs before `next build` on Vercel.
 *
 * - Never runs `drizzle-kit push --force`: it can silently DROP columns/tables
 *   from the live database. Destructive schema changes must be applied by hand
 *   with `npm run db:push` (which asks before dropping anything).
 * - Only touches the database on Production deployments, so Preview builds of
 *   branches / PRs can never change the live data.
 */
const env = process.env.VERCEL_ENV ?? "development";

if (env !== "production") {
  console.log(`[prebuild] VERCEL_ENV=${env}: skipping database sync.`);
  process.exit(0);
}

const steps = [
  "tsx scripts/ensure-schema.ts",
  "tsx scripts/seed-contact.ts",
  "tsx src/db/seed.ts",
  "tsx scripts/sync-hawza-catalog.ts",
  "tsx scripts/migrate-storage-urls.ts",
  "tsx scripts/sync-scholars.ts",
  "tsx scripts/import-tuhfa.ts --if-empty",
  "tsx scripts/sync-study-packages.ts",
  "tsx scripts/seed-translations.ts",
];

for (const step of steps) {
  console.log(`[prebuild] ${step}`);
  execSync(step, { stdio: "inherit" });
}
