import { pool } from "@/db";

/**
 * Database-backed login throttling (works across Vercel serverless instances).
 * After MAX_FAILURES wrong passwords within WINDOW_MINUTES, the IP or the email
 * is locked until the window expires. A successful login clears the email counter.
 */
const MAX_FAILURES_PER_EMAIL = 5;
const MAX_FAILURES_PER_IP = 20;
const WINDOW_MINUTES = 15;

function keysFor(ip: string, email: string) {
  return { ipKey: `ip:${ip}`, emailKey: `email:${email}` };
}

/** Returns the minutes left on a lock, or 0 if login may be attempted. */
export async function getLoginLockMinutes(ip: string, email: string): Promise<number> {
  const { ipKey, emailKey } = keysFor(ip, email);
  try {
    const { rows } = await pool.query<{ key: string; failures: number; mins_left: number }>(
      `SELECT key, failures,
              CEIL(EXTRACT(EPOCH FROM (window_start + ($3 || ' minutes')::interval - now())) / 60)::int AS mins_left
         FROM login_attempts
        WHERE key = ANY($1::text[])
          AND window_start > now() - ($3 || ' minutes')::interval
          AND failures >= CASE WHEN key = $2 THEN ${MAX_FAILURES_PER_EMAIL} ELSE ${MAX_FAILURES_PER_IP} END`,
      [[ipKey, emailKey], emailKey, String(WINDOW_MINUTES)]
    );
    return rows.reduce((max, r) => Math.max(max, r.mins_left || 1), 0);
  } catch (err) {
    // Never lock everyone out if the table is missing; just log it.
    console.error("login rate-limit check failed:", err);
    return 0;
  }
}

export async function recordLoginFailure(ip: string, email: string): Promise<void> {
  const { ipKey, emailKey } = keysFor(ip, email);
  try {
    await pool.query(
      `INSERT INTO login_attempts (key, failures, window_start)
       SELECT k, 1, now() FROM unnest($1::text[]) AS k
       ON CONFLICT (key) DO UPDATE SET
         failures = CASE WHEN login_attempts.window_start <= now() - ($2 || ' minutes')::interval
                         THEN 1 ELSE login_attempts.failures + 1 END,
         window_start = CASE WHEN login_attempts.window_start <= now() - ($2 || ' minutes')::interval
                             THEN now() ELSE login_attempts.window_start END`,
      [[ipKey, emailKey], String(WINDOW_MINUTES)]
    );
  } catch (err) {
    console.error("login rate-limit record failed:", err);
  }
}

export async function clearLoginFailures(email: string): Promise<void> {
  try {
    await pool.query(`DELETE FROM login_attempts WHERE key = $1`, [`email:${email}`]);
  } catch (err) {
    console.error("login rate-limit clear failed:", err);
  }
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "unknown";
}

/**
 * Generic fixed-window counter (shares the login_attempts table).
 * Records one hit for `key` and returns true while the key is still under `max` hits in the window.
 */
export async function takeRateLimit(key: string, max: number, windowMinutes: number): Promise<boolean> {
  try {
    const { rows } = await pool.query<{ failures: number }>(
      `INSERT INTO login_attempts (key, failures, window_start) VALUES ($1, 1, now())
       ON CONFLICT (key) DO UPDATE SET
         failures = CASE WHEN login_attempts.window_start <= now() - ($2 || ' minutes')::interval
                         THEN 1 ELSE login_attempts.failures + 1 END,
         window_start = CASE WHEN login_attempts.window_start <= now() - ($2 || ' minutes')::interval
                             THEN now() ELSE login_attempts.window_start END
       RETURNING failures`,
      [key, String(windowMinutes)]
    );
    return (rows[0]?.failures ?? 0) <= max;
  } catch (err) {
    console.error("rate-limit failed:", err);
    return true;
  }
}
