import { sql } from "drizzle-orm";
import { studyTopics } from "@/db/schema";

/**
 * A topic counts as study content only when it has a written explanation.
 * Index-only books keep chapters/topics (so lectures can be attached to them)
 * with an empty explanation, and must not be presented as "has commentary".
 */
export const topicHasStudyText = sql`${studyTopics.explanation} <> ''`;
