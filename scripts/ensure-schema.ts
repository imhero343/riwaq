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
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "scholar_id" integer REFERENCES "scholars"("id") ON DELETE SET NULL`,
    `ALTER TABLE "study_topics" ADD COLUMN IF NOT EXISTS "review_status" text DEFAULT 'pending' NOT NULL`,
    `ALTER TABLE "study_topics" ADD COLUMN IF NOT EXISTS "reviewed_by" integer REFERENCES "users"("id") ON DELETE SET NULL`,
    `ALTER TABLE "study_topics" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp`,
    `ALTER TABLE "study_topics" ADD COLUMN IF NOT EXISTS "study_content" jsonb`,
    `CREATE TABLE IF NOT EXISTS "reviewer_assignments" (
      "id" serial PRIMARY KEY NOT NULL,
      "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE CASCADE,
      "created_at" timestamp DEFAULT now() NOT NULL
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "reviewer_assignments_user_book_idx" ON "reviewer_assignments" ("user_id", "book_id")`,
    `CREATE TABLE IF NOT EXISTS "review_notes" (
      "id" serial PRIMARY KEY NOT NULL,
      "book_id" integer NOT NULL REFERENCES "books"("id") ON DELETE CASCADE,
      "topic_id" integer NOT NULL REFERENCES "study_topics"("id") ON DELETE CASCADE,
      "question_id" integer REFERENCES "quiz_questions"("id") ON DELETE SET NULL,
      "author_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
      "source" text DEFAULT 'reviewer' NOT NULL,
      "quote" text,
      "body" text NOT NULL,
      "status" text DEFAULT 'open' NOT NULL,
      "resolved_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
      "resolved_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS "review_notes_book_idx" ON "review_notes" ("book_id")`,
    `CREATE INDEX IF NOT EXISTS "review_notes_topic_idx" ON "review_notes" ("topic_id")`,
    // Student accounts: phone sign-in (no email) and profile.
    `ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "phone" text`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "users_phone_unique" ON "users" ("phone")`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "gender" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "city" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "hawza_node_id" integer REFERENCES "curriculum_nodes"("id") ON DELETE SET NULL`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "hawza_other" text`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "stage_node_id" integer REFERENCES "curriculum_nodes"("id") ON DELETE SET NULL`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "study_book_ids" jsonb DEFAULT '[]'::jsonb NOT NULL`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "teacher_status" text`,
    `CREATE TABLE IF NOT EXISTS "site_settings" (
      "key" text PRIMARY KEY NOT NULL,
      "value" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    )`,
    `CREATE SEQUENCE IF NOT EXISTS "annotations_seq"`,
    `CREATE TABLE IF NOT EXISTS "annotations" (
      "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "id" text NOT NULL,
      "volume_id" integer NOT NULL REFERENCES "book_volumes"("id") ON DELETE CASCADE,
      "page" integer NOT NULL,
      "data" jsonb NOT NULL,
      "updated_at" bigint NOT NULL,
      "deleted" boolean DEFAULT false NOT NULL,
      "seq" bigint DEFAULT nextval('annotations_seq') NOT NULL,
      PRIMARY KEY ("user_id", "id")
    )`,
    `CREATE INDEX IF NOT EXISTS "annotations_user_volume_seq_idx" ON "annotations" ("user_id", "volume_id", "seq")`,
    `CREATE TABLE IF NOT EXISTS "annotation_shares" (
      "id" serial PRIMARY KEY NOT NULL,
      "token" text NOT NULL UNIQUE,
      "owner_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "volume_id" integer NOT NULL REFERENCES "book_volumes"("id") ON DELETE CASCADE,
      "page_from" integer,
      "page_to" integer,
      "kinds" text DEFAULT 'all' NOT NULL,
      "title" text,
      "published" boolean DEFAULT false NOT NULL,
      "revoked_at" timestamp,
      "created_at" timestamp DEFAULT now() NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS "annotation_shares_owner_idx" ON "annotation_shares" ("owner_id", "volume_id")`,
    `CREATE INDEX IF NOT EXISTS "annotation_shares_published_idx" ON "annotation_shares" ("volume_id", "published")`,
    `CREATE TABLE IF NOT EXISTS "institutions" (
      "id" serial PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "kind" text DEFAULT 'hawza' NOT NULL,
      "country" text,
      "city" text,
      "hawza_node_id" integer REFERENCES "curriculum_nodes"("id") ON DELETE SET NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    )`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "institution_id" integer REFERENCES "institutions"("id") ON DELETE SET NULL`,
    `CREATE TABLE IF NOT EXISTS "institution_requests" (
      "id" serial PRIMARY KEY NOT NULL,
      "institution_id" integer NOT NULL REFERENCES "institutions"("id") ON DELETE CASCADE,
      "requested_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
      "kind" text NOT NULL,
      "target_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "note" text,
      "status" text DEFAULT 'pending' NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "decided_at" timestamp
    )`,
    `CREATE INDEX IF NOT EXISTS "institution_requests_status_idx" ON "institution_requests" ("status", "institution_id")`,
    `CREATE TABLE IF NOT EXISTS "classes" (
      "id" serial PRIMARY KEY NOT NULL,
      "teacher_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "name" text NOT NULL,
      "join_code" text NOT NULL UNIQUE,
      "created_at" timestamp DEFAULT now() NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS "classes_teacher_idx" ON "classes" ("teacher_id")`,
    `CREATE TABLE IF NOT EXISTS "class_members" (
      "class_id" integer NOT NULL REFERENCES "classes"("id") ON DELETE CASCADE,
      "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
      "joined_at" timestamp DEFAULT now() NOT NULL,
      PRIMARY KEY ("class_id", "user_id")
    )`,
    `CREATE INDEX IF NOT EXISTS "class_members_user_idx" ON "class_members" ("user_id")`,
    `ALTER TABLE "annotation_shares" ADD COLUMN IF NOT EXISTS "class_id" integer REFERENCES "classes"("id") ON DELETE CASCADE`,
    `CREATE INDEX IF NOT EXISTS "annotation_shares_class_idx" ON "annotation_shares" ("class_id", "volume_id")`,
    // Teachers used to be students with an approved request; they now have their own role.
    `UPDATE "users" SET "role" = 'teacher' WHERE "role" = 'student' AND "teacher_status" = 'approved'`,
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
