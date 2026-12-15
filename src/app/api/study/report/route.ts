import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "@/db";
import { reviewNotes, studyTopics } from "@/db/schema";
import { getClientIp } from "@/lib/login-rate-limit";
import { getCurrentUser } from "@/lib/auth";

/** Reports per IP per hour; keeps a flood of anonymous reports out of the notes list. */
const MAX_REPORTS_PER_HOUR = 8;

const schema = z.object({
  topicId: z.number().int().positive(),
  quote: z.string().trim().max(1500).nullable().optional(),
  body: z.string().trim().min(5).max(3000),
  website: z.string().optional(), // honeypot: real users never fill it
});

/** Counts this report against the IP's hourly budget; true when over the limit. */
async function overLimit(ip: string): Promise<boolean> {
  try {
    const { rows } = await pool.query<{ failures: number }>(
      `INSERT INTO login_attempts (key, failures, window_start) VALUES ($1, 1, now())
       ON CONFLICT (key) DO UPDATE SET
         failures = CASE WHEN login_attempts.window_start <= now() - interval '1 hour'
                         THEN 1 ELSE login_attempts.failures + 1 END,
         window_start = CASE WHEN login_attempts.window_start <= now() - interval '1 hour'
                             THEN now() ELSE login_attempts.window_start END
       RETURNING failures`,
      [`report:${ip}`]
    );
    return (rows[0]?.failures ?? 0) > MAX_REPORTS_PER_HOUR;
  } catch (err) {
    console.error("report rate-limit failed:", err);
    return false;
  }
}

/** A student's "report an error" on a topic: becomes an open review note. */
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const d = parsed.data;
  // Bots that fill the hidden field get a silent "ok".
  if (d.website) return NextResponse.json({ ok: true });

  if (await overLimit(getClientIp(request.headers))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const [topic] = await db
    .select({ id: studyTopics.id, bookId: studyTopics.bookId })
    .from(studyTopics)
    .where(eq(studyTopics.id, d.topicId))
    .limit(1);
  if (!topic) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const user = await getCurrentUser().catch(() => null);
  await db.insert(reviewNotes).values({
    bookId: topic.bookId,
    topicId: topic.id,
    authorId: user?.id ?? null,
    source: "student",
    quote: d.quote || null,
    body: d.body,
    status: "open",
  });
  return NextResponse.json({ ok: true });
}
