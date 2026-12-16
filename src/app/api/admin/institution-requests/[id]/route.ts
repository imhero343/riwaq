import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";

const decideSchema = z.object({ status: z.enum(["approved", "rejected"]) });

/** The admin approves (and applies) or rejects a manager's request. */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const parsed = decideSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  const id = Number((await context.params).id);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ institution_id: number; kind: string; target_user_id: number }>(
      `SELECT institution_id, kind, target_user_id FROM institution_requests
        WHERE id = $1 AND status = 'pending' FOR UPDATE`,
      [id]
    );
    const req = rows[0];
    if (!req) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "الطلب غير موجود أو حُسم" }, { status: 404 });
    }
    if (parsed.data.status === "approved") {
      if (req.kind === "add") {
        // A reviewer keeps reviewing; anyone else becomes a teacher of this institution.
        await client.query(
          `UPDATE users SET role = CASE WHEN role = 'reviewer' THEN 'reviewer' ELSE 'teacher' END,
                            teacher_status = 'approved', institution_id = $1
            WHERE id = $2 AND role IN ('student', 'teacher', 'reviewer')`,
          [req.institution_id, req.target_user_id]
        );
      } else {
        await client.query(
          `UPDATE users SET role = 'student', teacher_status = NULL, institution_id = NULL
            WHERE id = $1 AND institution_id = $2 AND role IN ('teacher', 'reviewer')`,
          [req.target_user_id, req.institution_id]
        );
      }
    }
    await client.query(`UPDATE institution_requests SET status = $1, decided_at = now() WHERE id = $2`, [
      parsed.data.status,
      id,
    ]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("institution request:", err);
    return NextResponse.json({ error: "تعذّر الحفظ" }, { status: 500 });
  } finally {
    client.release();
  }
  return NextResponse.json({ ok: true });
}
