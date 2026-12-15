/**
 * Reset an admin's password and clear login locks.
 *
 * Usage (production):
 *   vercel env pull .env.production.local --environment production
 *   npx tsx --env-file=.env.production.local scripts/reset-admin-password.ts
 *   rm .env.production.local
 *
 * The new password is typed in the terminal (hidden) — it never appears in
 * shell history or in any file.
 */
import readline from "readline";
import { eq, inArray, like, or } from "drizzle-orm";
import { db, pool } from "../src/db";
import { loginAttempts, sessions, users } from "../src/db/schema";
import { hashPassword } from "../src/lib/auth";

// One shared interface; lines are queued so typed and piped input both work.
const isTTY = Boolean(process.stdin.isTTY);
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: isTTY });
let muted = false;
if (isTTY) {
  const rlOut = rl as unknown as { _writeToOutput: (s: string) => void };
  const writeOriginal = rlOut._writeToOutput.bind(rl);
  // Hide what is typed for passwords.
  rlOut._writeToOutput = (s: string) => {
    if (!muted) writeOriginal(s);
  };
}
const queued: string[] = [];
const waiting: Array<(line: string) => void> = [];
let closed = false;
rl.on("line", (line) => {
  const next = waiting.shift();
  if (next) next(line);
  else queued.push(line);
});
rl.on("close", () => {
  closed = true;
  while (waiting.length) waiting.shift()!("");
});

function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question);
  muted = hidden;
  return new Promise((resolve) => {
    const done = (line: string) => {
      muted = false;
      if (hidden) process.stdout.write("\n");
      resolve(line.trim());
    };
    if (queued.length) done(queued.shift()!);
    else if (closed) done("");
    else waiting.push(done);
  });
}

async function main() {
  const admins = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(or(eq(users.role, "admin"), eq(users.role, "editor")));
  if (admins.length === 0) throw new Error("No admin account found in this database.");

  console.log("Admin accounts:");
  admins.forEach((a, i) => console.log(`  ${i + 1}. ${a.email} (${a.name})`));
  const pick = admins.length === 1 ? 1 : Number(await ask("Choose number: "));
  const admin = admins[pick - 1];
  if (!admin) throw new Error("Invalid choice.");

  const pw1 = await ask("New password: ", true);
  const pw2 = await ask("Repeat new password: ", true);
  if (pw1.length < 4) throw new Error("Password must be at least 4 characters.");
  if (pw1 !== pw2) throw new Error("Passwords do not match.");

  await db.update(users).set({ passwordHash: hashPassword(pw1) }).where(eq(users.id, admin.id));
  // Sign out old sessions and lift any "too many attempts" lock.
  await db.delete(sessions).where(eq(sessions.userId, admin.id));
  await db
    .delete(loginAttempts)
    .where(or(like(loginAttempts.key, "ip:%"), inArray(loginAttempts.key, [`email:${admin.email}`])));

  console.log(`\nDone. Sign in at /admin/login with: ${admin.email}`);
}

main()
  .catch((err) => {
    console.error("Error:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => {
    rl.close();
    return pool.end();
  });
