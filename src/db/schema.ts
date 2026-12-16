import type { StudyContent } from "../lib/study-content";
import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  bigint,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  // Staff sign in by email; students sign in by phone and have no email.
  email: text("email").unique(),
  phone: text("phone").unique(), // normalized "+9647701234567"
  passwordHash: text("password_hash").notNull(),
  // Staff: 'admin' | 'editor'. Phone accounts start as 'student'; the admin can make them
  // 'teacher', 'reviewer' (a teacher who also reviews content) or 'manager' (runs an institution).
  role: text("role").notNull().default("admin"),
  // Student profile (all null for staff).
  gender: text("gender"), // 'male' | 'female'
  country: text("country"), // ISO code from the list, or a written name
  city: text("city"),
  hawzaNodeId: integer("hawza_node_id").references((): AnyPgColumn => curriculumNodes.id, {
    onDelete: "set null",
  }),
  hawzaOther: text("hawza_other"), // written in when the seminary is not on the site
  stageNodeId: integer("stage_node_id").references((): AnyPgColumn => curriculumNodes.id, {
    onDelete: "set null",
  }),
  studyBookIds: jsonb("study_book_ids").$type<number[]>().notNull().default([]),
  // null | 'pending' | 'approved' | 'rejected' — "I'm a teacher" request reviewed by the admin.
  teacherStatus: text("teacher_status"),
  // The institution a teacher teaches at, or the one a manager runs.
  institutionId: integer("institution_id").references((): AnyPgColumn => institutions.id, {
    onDelete: "set null",
  }),
  // Optional link to the public scholar page (used for the "reviewed by" badge).
  scholarId: integer("scholar_id").references((): AnyPgColumn => scholars.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Failed-login counters (by IP and by email) used to slow down password guessing.
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  failures: integer("failures").default(0).notNull(),
  windowStart: timestamp("window_start").defaultNow().notNull(),
});

export type NodeTranslationMap = Partial<
  Record<"fa" | "en", { name?: string; nodeType?: string; description?: string }>
>;

export type ScienceTranslationMap = Partial<
  Record<"fa" | "en", { name?: string; description?: string }>
>;

export type BookTranslationMap = Partial<
  Record<
    "fa" | "en",
    {
      title?: string;
      subtitle?: string;
      author?: string;
      investigator?: string;
      description?: string;
      studyOverview?: string;
    }
  >
>;

/**
 * Unlimited-depth self-referencing Hawza hierarchy tree:
 * e.g. Hawza / Track -> Level (المقدمات) -> Stage (المرحلة الأولى..الخامسة) -> Term (الفصل الأول) -> ...
 * Admin has full control over depth, naming, nodeType labels, order, and parent changes.
 */
export const curriculumNodes = pgTable(
  "curriculum_nodes",
  {
    id: serial("id").primaryKey(),
    parentId: integer("parent_id").references(
      (): AnyPgColumn => curriculumNodes.id,
      { onDelete: "cascade" }
    ),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    nodeType: text("node_type").notNull().default("مرحلة"), // حوزة | منهج | مستوى | مرحلة | سنة | فصل | أي تسمية حرة
    description: text("description"),
    translations: jsonb("translations")
      .$type<NodeTranslationMap>()
      .notNull()
      .default({}),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("curriculum_nodes_parent_idx").on(table.parentId)]
);

export const sciences = pgTable("sciences", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  translations: jsonb("translations")
    .$type<ScienceTranslationMap>()
    .notNull()
    .default({}),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const books = pgTable(
  "books",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    author: text("author").notNull(),
    investigator: text("investigator"),
    description: text("description"),
    coverPath: text("cover_path"),
    scienceId: integer("science_id").references(() => sciences.id, {
      onDelete: "set null",
    }),
    authorScholarId: integer("author_scholar_id").references(() => scholars.id, {
      onDelete: "set null",
    }),
    telegramUrl: text("telegram_url"),
    studyOverview: text("study_overview"),
    // sha256 of the last study package synced per language, e.g. { ar: "ab12…" }
    studyPackageHashes: jsonb("study_package_hashes")
      .$type<Partial<Record<"ar" | "fa" | "en", string>>>()
      .notNull()
      .default({}),
    translations: jsonb("translations")
      .$type<BookTranslationMap>()
      .notNull()
      .default({}),
    normalizedTitle: text("normalized_title").notNull(),
    normalizedAuthor: text("normalized_author").notNull(),
    isPublished: boolean("is_published").notNull().default(true),
    isFeatured: boolean("is_featured").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("books_science_idx").on(table.scienceId),
    index("books_norm_title_idx").on(table.normalizedTitle),
  ]
);

/**
 * Links books to any node in the curriculum tree (many-to-many without duplicating books).
 */
export const nodeBooks = pgTable(
  "node_books",
  {
    id: serial("id").primaryKey(),
    nodeId: integer("node_id")
      .notNull()
      .references(() => curriculumNodes.id, { onDelete: "cascade" }),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    term: text("term"),
    notes: text("notes"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("node_books_node_book_uidx").on(table.nodeId, table.bookId),
    index("node_books_node_idx").on(table.nodeId),
    index("node_books_book_idx").on(table.bookId),
  ]
);

export const bookVolumes = pgTable(
  "book_volumes",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    volumeNumber: integer("volume_number").notNull().default(1),
    title: text("title").notNull(),
    pdfPath: text("pdf_path"),
    pdfSizeBytes: bigint("pdf_size_bytes", { mode: "number" }),
    pageCount: integer("page_count"),
    telegramUrl: text("telegram_url"),
    storageProvider: text("storage_provider").notNull().default("local"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("book_volumes_book_idx").on(table.bookId)]
);

export const supplements = pgTable(
  "supplements",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    type: text("type").notNull().default("tree"), // 'tree' | 'summary' | 'footnote' | 'exam' | 'other'
    description: text("description"),
    filePath: text("file_path"),
    fileSizeBytes: bigint("file_size_bytes", { mode: "number" }),
    mimeType: text("mime_type"),
    telegramUrl: text("telegram_url"),
    storageProvider: text("storage_provider").notNull().default("local"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("supplements_book_idx").on(table.bookId)]
);

/* Interactive Study Mode Tables (Imported from AI-generated riwaq-study-v1 JSON or edited manually) */
export const studyChapters = pgTable(
  "study_chapters",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    language: text("language").notNull().default("ar"), // 'ar' | 'fa' | 'en'
    volumeNumber: integer("volume_number"),
    // Stable identity across re-imports (e.g. "c2"); lets syncs update in place.
    key: text("key"),
    title: text("title").notNull(),
    summary: text("summary"),
    pageStart: integer("page_start"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("study_chapters_book_idx").on(table.bookId),
    uniqueIndex("study_chapters_key_idx").on(table.bookId, table.language, table.key),
  ]
);

export const studyTopics = pgTable(
  "study_topics",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    chapterId: integer("chapter_id")
      .notNull()
      .references(() => studyChapters.id, { onDelete: "cascade" }),
    language: text("language").notNull().default("ar"), // 'ar' | 'fa' | 'en'
    // Stable identity across re-imports (e.g. "c2-t3").
    key: text("key"),
    // Set once the topic was edited in the app or approved by a reviewer:
    // package syncs then leave its content alone.
    contentLocked: boolean("content_locked").notNull().default(false),
    // Teacher review: 'pending' | 'needs_fix' | 'approved'
    reviewStatus: text("review_status").notNull().default("pending"),
    reviewedBy: integer("reviewed_by").references((): AnyPgColumn => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at"),
    title: text("title").notNull(),
    pageStart: integer("page_start"),
    pageEnd: integer("page_end"),
    originalText: text("original_text"),
    summary: text("summary"),
    explanation: text("explanation").notNull(),
    keyPoints: jsonb("key_points").$type<string[]>().notNull().default([]),
    terms: jsonb("terms")
      .$type<Array<{ term: string; definition: string }>>()
      .notNull()
      .default([]),
    // Paragraph-by-paragraph study content (see src/lib/study-content.ts); null for older packages.
    studyContent: jsonb("study_content").$type<StudyContent>(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("study_topics_book_idx").on(table.bookId),
    index("study_topics_chapter_idx").on(table.chapterId),
    uniqueIndex("study_topics_key_idx").on(table.bookId, table.language, table.key),
  ]
);

export type QuizQuestionPayload =
  | { options: string[]; correctIndex: number }
  | { correctAnswer: boolean }
  | { blanks: string[][] }
  | { acceptedAnswers: string[] };

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    chapterId: integer("chapter_id").references(() => studyChapters.id, {
      onDelete: "cascade",
    }),
    topicId: integer("topic_id").references(() => studyTopics.id, {
      onDelete: "cascade",
    }),
    language: text("language").notNull().default("ar"), // 'ar' | 'fa' | 'en'
    scope: text("scope").notNull().default("topic"), // 'topic' | 'chapter' | 'book'
    // Stable identity across re-imports (e.g. "c2-t3-q1", "c2-exam-q4", "book-q7").
    key: text("key"),
    contentLocked: boolean("content_locked").notNull().default(false),
    type: text("type").notNull(), // 'mcq' | 'true_false' | 'fill_blank' | 'short_answer'
    difficulty: text("difficulty").notNull().default("medium"), // 'easy' | 'medium' | 'hard'
    question: text("question").notNull(),
    payload: jsonb("payload").$type<QuizQuestionPayload>().notNull(),
    explanation: text("explanation"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("quiz_questions_book_idx").on(table.bookId),
    index("quiz_questions_chapter_idx").on(table.chapterId),
    index("quiz_questions_topic_idx").on(table.topicId),
    uniqueIndex("quiz_questions_key_idx").on(table.bookId, table.language, table.key),
  ]
);

/* Teacher review of AI-generated study content */
export const reviewerAssignments = pgTable(
  "reviewer_assignments",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("reviewer_assignments_user_book_idx").on(table.userId, table.bookId)]
);

export const reviewNotes = pgTable(
  "review_notes",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    topicId: integer("topic_id")
      .notNull()
      .references(() => studyTopics.id, { onDelete: "cascade" }),
    questionId: integer("question_id").references(() => quizQuestions.id, {
      onDelete: "set null",
    }),
    authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
    source: text("source").notNull().default("reviewer"), // 'reviewer' | 'student'
    quote: text("quote"),
    body: text("body").notNull(),
    status: text("status").notNull().default("open"), // 'open' | 'resolved'
    resolvedBy: integer("resolved_by").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: timestamp("resolved_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("review_notes_book_idx").on(table.bookId),
    index("review_notes_topic_idx").on(table.topicId),
  ]
);

/* Scholars Directory (Authors & Teaching Lecturers) */
export const scholars = pgTable(
  "scholars",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    role: text("role").notNull().default("author"), // 'author' | 'teacher' | 'both'
    title: text("title"),
    era: text("era"),
    hawza: text("hawza"),
    bio: text("bio"),
    avatarPath: text("avatar_path"),
    youtubeUrl: text("youtube_url"),
    websiteUrl: text("website_url"),
    normalizedName: text("normalized_name").notNull(),
    isFeatured: boolean("is_featured").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("scholars_role_idx").on(table.role),
    index("scholars_norm_name_idx").on(table.normalizedName),
  ]
);

/* Teaching Video Lectures & Multi-Teacher System */
export const bookTeachers = pgTable(
  "book_teachers",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    scholarId: integer("scholar_id").references(() => scholars.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    title: text("title"),
    bio: text("bio"),
    playlistUrl: text("playlist_url"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("book_teachers_book_idx").on(table.bookId),
    index("book_teachers_scholar_idx").on(table.scholarId),
  ]
);

export const lessonVideos = pgTable(
  "lesson_videos",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => bookTeachers.id, { onDelete: "cascade" }),
    chapterId: integer("chapter_id").references(() => studyChapters.id, {
      onDelete: "set null",
    }),
    topicId: integer("topic_id").references(() => studyTopics.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    sourceType: text("source_type").notNull().default("youtube"), // 'youtube' | 'direct'
    videoUrl: text("video_url").notNull(),
    youtubeId: text("youtube_id"),
    downloadFilePath: text("download_file_path"),
    downloadFileSizeBytes: bigint("download_file_size_bytes", { mode: "number" }),
    startSeconds: integer("start_seconds").notNull().default(0),
    endSeconds: integer("end_seconds"),
    durationSeconds: integer("duration_seconds"),
    notes: text("notes"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("lesson_videos_book_idx").on(table.bookId),
    index("lesson_videos_teacher_idx").on(table.teacherId),
    index("lesson_videos_chapter_idx").on(table.chapterId),
    index("lesson_videos_topic_idx").on(table.topicId),
  ]
);

/* Uploaded Teaching Audio Lectures (Direct site/CDN storage + Multi-Teacher & Multi-Topic Split) */
export const lessonAudios = pgTable(
  "lesson_audios",
  {
    id: serial("id").primaryKey(),
    bookId: integer("book_id")
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => bookTeachers.id, { onDelete: "cascade" }),
    chapterId: integer("chapter_id").references(() => studyChapters.id, {
      onDelete: "set null",
    }),
    topicId: integer("topic_id").references(() => studyTopics.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    filePath: text("file_path").notNull(),
    fileSizeBytes: bigint("file_size_bytes", { mode: "number" }),
    mimeType: text("mime_type"),
    storageProvider: text("storage_provider").notNull().default("local"), // 'local' | 'vercel-blob'
    startSeconds: integer("start_seconds").notNull().default(0),
    endSeconds: integer("end_seconds"),
    durationSeconds: integer("duration_seconds"),
    notes: text("notes"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("lesson_audios_book_idx").on(table.bookId),
    index("lesson_audios_teacher_idx").on(table.teacherId),
    index("lesson_audios_chapter_idx").on(table.chapterId),
    index("lesson_audios_topic_idx").on(table.topicId),
  ]
);

/* Relations */
export const curriculumNodesRelations = relations(
  curriculumNodes,
  ({ one, many }) => ({
    parent: one(curriculumNodes, {
      fields: [curriculumNodes.parentId],
      references: [curriculumNodes.id],
      relationName: "node_hierarchy",
    }),
    children: many(curriculumNodes, { relationName: "node_hierarchy" }),
    nodeBooks: many(nodeBooks),
  })
);

export const sciencesRelations = relations(sciences, ({ many }) => ({
  books: many(books),
}));

export const booksRelations = relations(books, ({ one, many }) => ({
  science: one(sciences, {
    fields: [books.scienceId],
    references: [sciences.id],
  }),
  authorScholar: one(scholars, {
    fields: [books.authorScholarId],
    references: [scholars.id],
  }),
  volumes: many(bookVolumes),
  supplements: many(supplements),
  nodeBooks: many(nodeBooks),
  studyChapters: many(studyChapters),
  studyTopics: many(studyTopics),
  quizQuestions: many(quizQuestions),
  teachers: many(bookTeachers),
  lessonVideos: many(lessonVideos),
  lessonAudios: many(lessonAudios),
}));

export const nodeBooksRelations = relations(nodeBooks, ({ one }) => ({
  node: one(curriculumNodes, {
    fields: [nodeBooks.nodeId],
    references: [curriculumNodes.id],
  }),
  book: one(books, {
    fields: [nodeBooks.bookId],
    references: [books.id],
  }),
}));

export const bookVolumesRelations = relations(bookVolumes, ({ one }) => ({
  book: one(books, {
    fields: [bookVolumes.bookId],
    references: [books.id],
  }),
}));

export const supplementsRelations = relations(supplements, ({ one }) => ({
  book: one(books, {
    fields: [supplements.bookId],
    references: [books.id],
  }),
}));

export const studyChaptersRelations = relations(
  studyChapters,
  ({ one, many }) => ({
    book: one(books, {
      fields: [studyChapters.bookId],
      references: [books.id],
    }),
    topics: many(studyTopics),
    questions: many(quizQuestions),
  })
);

export const studyTopicsRelations = relations(studyTopics, ({ one, many }) => ({
  book: one(books, {
    fields: [studyTopics.bookId],
    references: [books.id],
  }),
  chapter: one(studyChapters, {
    fields: [studyTopics.chapterId],
    references: [studyChapters.id],
  }),
  questions: many(quizQuestions),
}));

export const quizQuestionsRelations = relations(quizQuestions, ({ one }) => ({
  book: one(books, {
    fields: [quizQuestions.bookId],
    references: [books.id],
  }),
  chapter: one(studyChapters, {
    fields: [quizQuestions.chapterId],
    references: [studyChapters.id],
  }),
  topic: one(studyTopics, {
    fields: [quizQuestions.topicId],
    references: [studyTopics.id],
  }),
}));

export const scholarsRelations = relations(scholars, ({ many }) => ({
  authoredBooks: many(books),
  teachingAssignments: many(bookTeachers),
}));

export const bookTeachersRelations = relations(bookTeachers, ({ one, many }) => ({
  book: one(books, {
    fields: [bookTeachers.bookId],
    references: [books.id],
  }),
  scholar: one(scholars, {
    fields: [bookTeachers.scholarId],
    references: [scholars.id],
  }),
  videos: many(lessonVideos),
  audios: many(lessonAudios),
}));

export const lessonVideosRelations = relations(lessonVideos, ({ one }) => ({
  book: one(books, {
    fields: [lessonVideos.bookId],
    references: [books.id],
  }),
  teacher: one(bookTeachers, {
    fields: [lessonVideos.teacherId],
    references: [bookTeachers.id],
  }),
  chapter: one(studyChapters, {
    fields: [lessonVideos.chapterId],
    references: [studyChapters.id],
  }),
  topic: one(studyTopics, {
    fields: [lessonVideos.topicId],
    references: [studyTopics.id],
  }),
}));

export const lessonAudiosRelations = relations(lessonAudios, ({ one }) => ({
  book: one(books, {
    fields: [lessonAudios.bookId],
    references: [books.id],
  }),
  teacher: one(bookTeachers, {
    fields: [lessonAudios.teacherId],
    references: [bookTeachers.id],
  }),
  chapter: one(studyChapters, {
    fields: [lessonAudios.chapterId],
    references: [studyChapters.id],
  }),
  topic: one(studyTopics, {
    fields: [lessonAudios.topicId],
    references: [studyTopics.id],
  }),
}));

export type CurriculumNode = typeof curriculumNodes.$inferSelect;
export type Science = typeof sciences.$inferSelect;
export type Book = typeof books.$inferSelect;
export type NodeBook = typeof nodeBooks.$inferSelect;
export type BookVolume = typeof bookVolumes.$inferSelect;
export type Supplement = typeof supplements.$inferSelect;
export type StudyChapter = typeof studyChapters.$inferSelect;
export type StudyTopic = typeof studyTopics.$inferSelect;
export type QuizQuestion = typeof quizQuestions.$inferSelect;
export type Scholar = typeof scholars.$inferSelect;
export type BookTeacher = typeof bookTeachers.$inferSelect;
export type LessonVideo = typeof lessonVideos.$inferSelect;
export type LessonAudio = typeof lessonAudios.$inferSelect;

/** Small key/value store for site-wide settings edited in the dashboard (contact details, …). */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull().default({}),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Students' PDF annotations, one row per item (stroke or note), synced from devices.
 * `updatedAt` is the device's edit time (newest edit wins); `seq` is a server counter
 * so each device can ask for "what changed since my last sync".
 */
export const annotations = pgTable(
  "annotations",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    volumeId: integer("volume_id")
      .notNull()
      .references(() => bookVolumes.id, { onDelete: "cascade" }),
    page: integer("page").notNull(),
    data: jsonb("data").notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
    deleted: boolean("deleted").notNull().default(false),
    seq: bigint("seq", { mode: "number" }).notNull().default(sql`nextval('annotations_seq')`),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("annotations_user_volume_seq_idx").on(table.userId, table.volumeId, table.seq),
  ]
);

/**
 * A link that shows some of a user's annotations to others (live: later edits show too).
 * Scope: a page range (or the whole volume) and which kinds (marks, notes or both).
 * `published` = a teacher's share listed on the book page for every student.
 */
export const annotationShares = pgTable(
  "annotation_shares",
  {
    id: serial("id").primaryKey(),
    token: text("token").notNull().unique(),
    ownerId: integer("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    volumeId: integer("volume_id")
      .notNull()
      .references(() => bookVolumes.id, { onDelete: "cascade" }),
    pageFrom: integer("page_from"),
    pageTo: integer("page_to"),
    kinds: text("kinds").notNull().default("all"), // 'all' | 'marks' | 'notes'
    title: text("title"),
    published: boolean("published").notNull().default(false),
    // Set when shared with one class only: then only its members (and the teacher) can open it.
    classId: integer("class_id").references((): AnyPgColumn => classes.id, { onDelete: "cascade" }),
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("annotation_shares_owner_idx").on(table.ownerId, table.volumeId),
    index("annotation_shares_published_idx").on(table.volumeId, table.published),
    index("annotation_shares_class_idx").on(table.classId, table.volumeId),
  ]
);

/* Institutions (a hawza or an Islamic college), each with its own managers and teachers */
export const institutions = pgTable("institutions", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("hawza"), // 'hawza' | 'college'
  country: text("country"),
  city: text("city"),
  hawzaNodeId: integer("hawza_node_id").references((): AnyPgColumn => curriculumNodes.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** A manager asks the admin to add a teacher to (or remove one from) the institution. */
export const institutionRequests = pgTable(
  "institution_requests",
  {
    id: serial("id").primaryKey(),
    institutionId: integer("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    requestedBy: integer("requested_by").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").notNull(), // 'add' | 'remove'
    targetUserId: integer("target_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    note: text("note"),
    status: text("status").notNull().default("pending"), // 'pending' | 'approved' | 'rejected'
    createdAt: timestamp("created_at").defaultNow().notNull(),
    decidedAt: timestamp("decided_at"),
  },
  (table) => [index("institution_requests_status_idx").on(table.status, table.institutionId)]
);

/* Classes: a teacher publishes annotations to the students who joined with the code */
export const classes = pgTable(
  "classes",
  {
    id: serial("id").primaryKey(),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    joinCode: text("join_code").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("classes_teacher_idx").on(table.teacherId)]
);

export const classMembers = pgTable(
  "class_members",
  {
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.classId, table.userId] }), index("class_members_user_idx").on(table.userId)]
);
