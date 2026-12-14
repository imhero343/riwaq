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
    `CREATE TABLE IF NOT EXISTS "scholars" (
      "id" serial PRIMARY KEY NOT NULL,
      "slug" text NOT NULL UNIQUE,
      "name" text NOT NULL,
      "role" text DEFAULT 'author' NOT NULL,
      "title" text,
      "era" text,
      "hawza" text,
      "bio" text,
      "avatar_path" text,
      "youtube_url" text,
      "website_url" text,
      "normalized_name" text NOT NULL,
      "is_featured" boolean DEFAULT false NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS "scholars_role_idx" ON "scholars" ("role")`,
    `CREATE INDEX IF NOT EXISTS "scholars_norm_name_idx" ON "scholars" ("normalized_name")`,
    `ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "author_scholar_id" integer REFERENCES "scholars"("id") ON DELETE SET NULL`,
    `CREATE TABLE IF NOT EXISTS "book_teachers" (
      "id" serial PRIMARY KEY NOT NULL,
      "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE CASCADE,
      "scholar_id" integer REFERENCES "scholars"("id") ON DELETE SET NULL,
      "name" text NOT NULL,
      "title" text,
      "bio" text,
      "playlist_url" text,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    )`,
    `ALTER TABLE "book_teachers" ADD COLUMN IF NOT EXISTS "scholar_id" integer REFERENCES "scholars"("id") ON DELETE SET NULL`,
    `CREATE INDEX IF NOT EXISTS "book_teachers_book_idx" ON "book_teachers" ("book_id")`,
    `CREATE INDEX IF NOT EXISTS "book_teachers_scholar_idx" ON "book_teachers" ("scholar_id")`,
    `CREATE TABLE IF NOT EXISTS "lesson_videos" (
      "id" serial PRIMARY KEY NOT NULL,
      "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE CASCADE,
      "teacher_id" integer NOT NULL REFERENCES "book_teachers"("id") ON DELETE CASCADE,
      "chapter_id" integer REFERENCES "study_chapters"("id") ON DELETE SET NULL,
      "topic_id" integer REFERENCES "study_topics"("id") ON DELETE SET NULL,
      "title" text NOT NULL,
      "source_type" text DEFAULT 'youtube' NOT NULL,
      "video_url" text NOT NULL,
      "youtube_id" text,
      "start_seconds" integer DEFAULT 0 NOT NULL,
      "end_seconds" integer,
      "duration_seconds" integer,
      "notes" text,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    )`,
    `ALTER TABLE "lesson_videos" ADD COLUMN IF NOT EXISTS "download_file_path" text`,
    `ALTER TABLE "lesson_videos" ADD COLUMN IF NOT EXISTS "download_file_size_bytes" bigint`,
    `CREATE INDEX IF NOT EXISTS "lesson_videos_book_idx" ON "lesson_videos" ("book_id")`,
    `CREATE INDEX IF NOT EXISTS "lesson_videos_teacher_idx" ON "lesson_videos" ("teacher_id")`,
    `CREATE INDEX IF NOT EXISTS "lesson_videos_chapter_idx" ON "lesson_videos" ("chapter_id")`,
    `CREATE INDEX IF NOT EXISTS "lesson_videos_topic_idx" ON "lesson_videos" ("topic_id")`,
    `CREATE TABLE IF NOT EXISTS "lesson_audios" (
      "id" serial PRIMARY KEY NOT NULL,
      "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE CASCADE,
      "teacher_id" integer NOT NULL REFERENCES "book_teachers"("id") ON DELETE CASCADE,
      "chapter_id" integer REFERENCES "study_chapters"("id") ON DELETE SET NULL,
      "topic_id" integer REFERENCES "study_topics"("id") ON DELETE SET NULL,
      "title" text NOT NULL,
      "file_path" text NOT NULL,
      "file_size_bytes" bigint,
      "mime_type" text,
      "storage_provider" text DEFAULT 'local' NOT NULL,
      "start_seconds" integer DEFAULT 0 NOT NULL,
      "end_seconds" integer,
      "duration_seconds" integer,
      "notes" text,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS "lesson_audios_book_idx" ON "lesson_audios" ("book_id")`,
    `CREATE INDEX IF NOT EXISTS "lesson_audios_teacher_idx" ON "lesson_audios" ("teacher_id")`,
    `CREATE INDEX IF NOT EXISTS "lesson_audios_chapter_idx" ON "lesson_audios" ("chapter_id")`,
    `CREATE INDEX IF NOT EXISTS "lesson_audios_topic_idx" ON "lesson_audios" ("topic_id")`,
    `ALTER TABLE "study_chapters" ADD COLUMN IF NOT EXISTS "key" text`,
    `ALTER TABLE "study_topics" ADD COLUMN IF NOT EXISTS "key" text`,
    `ALTER TABLE "study_topics" ADD COLUMN IF NOT EXISTS "content_locked" boolean DEFAULT false NOT NULL`,
    `ALTER TABLE "quiz_questions" ADD COLUMN IF NOT EXISTS "key" text`,
    `ALTER TABLE "quiz_questions" ADD COLUMN IF NOT EXISTS "content_locked" boolean DEFAULT false NOT NULL`,
    `ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "study_package_hashes" jsonb DEFAULT '{}'::jsonb NOT NULL`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "study_chapters_key_idx" ON "study_chapters" ("book_id", "language", "key")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "study_topics_key_idx" ON "study_topics" ("book_id", "language", "key")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "quiz_questions_key_idx" ON "quiz_questions" ("book_id", "language", "key")`,
    `CREATE TABLE IF NOT EXISTS "login_attempts" (
      "key" text PRIMARY KEY NOT NULL,
      "failures" integer DEFAULT 0 NOT NULL,
      "window_start" timestamp DEFAULT now() NOT NULL
    )`,
  ];

  for (const sql of statements) {
    await pool.query(sql);
  }
  console.log("Schema columns, video & audio tables verified cleanly.");
}

ensureSchema()
  .catch((err) => {
    console.error("Schema ensure error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
