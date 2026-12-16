import { NextRequest, NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "@/db";
import { books, curriculumNodes, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { profileSchema } from "@/lib/student";

/** True when `nodeId` is `ancestorId` or sits somewhere below it in the curriculum tree. */
async function isWithin(nodeId: number, ancestorId: number): Promise<boolean> {
  const { rows } = await pool.query<{ ok: boolean }>(
    `WITH RECURSIVE up AS (
       SELECT id, parent_id FROM curriculum_nodes WHERE id = $1
       UNION ALL
       SELECT n.id, n.parent_id FROM curriculum_nodes n JOIN up ON n.id = up.parent_id
     ) SELECT EXISTS (SELECT 1 FROM up WHERE id = $2) AS ok`,
    [nodeId, ancestorId]
  );
  return Boolean(rows[0]?.ok);
}

export async function PATCH(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const d = parsed.data;
  const [current] = await db.select().from(users).where(eq(users.id, me.id)).limit(1);
  if (!current) return NextResponse.json({ error: "الحساب غير موجود" }, { status: 404 });

  const patch: Partial<typeof users.$inferInsert> = {};
  if (d.name !== undefined) patch.name = d.name;
  if (d.gender !== undefined) patch.gender = d.gender;
  if (d.country !== undefined) patch.country = d.country;
  if (d.city !== undefined) patch.city = d.city;

  // Seminary: a top-level node of the tree, or a written name — never both.
  if (d.hawzaNodeId !== undefined || d.hawzaOther !== undefined) {
    const hawzaNodeId = d.hawzaNodeId ?? null;
    const hawzaOther = hawzaNodeId ? null : d.hawzaOther?.trim() || null;
    if (hawzaNodeId) {
      const [n] = await db
        .select({ parentId: curriculumNodes.parentId })
        .from(curriculumNodes)
        .where(eq(curriculumNodes.id, hawzaNodeId))
        .limit(1);
      if (!n || n.parentId !== null) return NextResponse.json({ error: "الحوزة غير صحيحة" }, { status: 400 });
    }
    patch.hawzaNodeId = hawzaNodeId;
    patch.hawzaOther = hawzaOther;
    // A new seminary clears a stage that belonged to the old one.
    if (d.stageNodeId === undefined && current.stageNodeId && (!hawzaNodeId || !(await isWithin(current.stageNodeId, hawzaNodeId)))) {
      patch.stageNodeId = null;
    }
  }
  if (d.stageNodeId !== undefined) {
    const hawza = patch.hawzaNodeId !== undefined ? patch.hawzaNodeId : current.hawzaNodeId;
    if (d.stageNodeId && (!hawza || !(await isWithin(d.stageNodeId, hawza)))) {
      return NextResponse.json({ error: "المرحلة لا تتبع الحوزة المختارة" }, { status: 400 });
    }
    patch.stageNodeId = d.stageNodeId;
  }

  if (d.studyBookIds !== undefined) {
    const ids = [...new Set(d.studyBookIds)];
    const found = ids.length
      ? await db.select({ id: books.id }).from(books).where(inArray(books.id, ids))
      : [];
    const ok = new Set(found.map((b) => b.id));
    patch.studyBookIds = ids.filter((id) => ok.has(id));
  }

  if (d.requestTeacher !== undefined) {
    if (d.requestTeacher && current.teacherStatus !== "approved") patch.teacherStatus = "pending";
    if (!d.requestTeacher && current.teacherStatus === "pending") patch.teacherStatus = null;
  }

  if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, me.id));
  return NextResponse.json({ ok: true });
}
