import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { canViewShare, getShare, getShareItems } from "@/lib/shares";

/** The live items of a share (anyone with the link; a class share only for its members). */
export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const share = await getShare((await context.params).token);
  if (!share) return NextResponse.json({ error: "الرابط غير موجود أو أُوقف" }, { status: 404 });
  if (share.classId != null) {
    const me = await getCurrentUser();
    if (!(await canViewShare(share, me?.id ?? null))) {
      return NextResponse.json({ error: "هذه التأشيرات لطلاب الصف فقط", classOnly: true }, { status: 403 });
    }
  }
  const { ownerId: _owner, ...publicShare } = share;
  void _owner;
  return NextResponse.json(
    { share: publicShare, items: await getShareItems(share) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** The owner stops a share; the link stops working at once. */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const { rowCount } = await pool.query(
    `UPDATE annotation_shares SET revoked_at = now() WHERE token = $1 AND owner_id = $2 AND revoked_at IS NULL`,
    [(await context.params).token, me.id]
  );
  if (!rowCount) return NextResponse.json({ error: "الرابط غير موجود" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
