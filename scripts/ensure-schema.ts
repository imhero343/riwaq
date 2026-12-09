import "dotenv/config";
import { pool } from "../src/db";

/**
 * Idempotent additive schema guard.
 * Ensures newly added columns exist cleanly across PostgreSQL 14–17 (including Neon PG 17,
 * where drizzle-kit 0.30.x can hit a false-positive 42P16 primary-key diff on existing tables).
 */
async function ensureSchema() {
  const statements = [
    `ALTER TABLE "curriculum_nodes" ADD COLUMN IF NOT EXISTS "translations" jsonb DEFAULT '{}'::jsonb NOT NULL`,
    `ALTER TABLE "sciences" ADD COLUMN IF NOT EXISTS "translations" jsonb DEFAULT '{}'::jsonb NOT NULL`,
    `ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "translations" jsonb DEFAULT '{}'::jsonb NOT NULL`,
    `ALTER TABLE "study_chapters" ADD COLUMN IF NOT EXISTS "language" text DEFAULT 'ar' NOT NULL`,
    `ALTER TABLE "study_topics" ADD COLUMN IF NOT EXISTS "language" text DEFAULT 'ar' NOT NULL`,
    `ALTER TABLE "quiz_questions" ADD COLUMN IF NOT EXISTS "language" text DEFAULT 'ar' NOT NULL`,
  ];

  for (const sql of statements) {
    await pool.query(sql);
  }
  console.log("Schema columns verified cleanly (translations + study language).");
}

ensureSchema()
  .catch((err) => {
    console.error("Schema ensure error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
