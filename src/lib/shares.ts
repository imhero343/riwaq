import crypto from "crypto";
import { pool } from "@/db";
import { isTeacher, TEACHING_ROLES } from "@/lib/roles";

/** Sharing annotations by link (server side). */

export type ShareKinds = "all" | "marks" | "notes";

export interface ShareInfo {
  id: number;
  token: string;
  ownerId: number;
  ownerName: string;
  volumeId: number;
  bookSlug: string;
  pageFrom: number | null;
  pageTo: number | null;
  kinds: ShareKinds;
  title: string | null;
  published: boolean;
  /** Shared with one class only. */
  classId: number | null;
  className: string | null;
  createdAt: string;
}

export function newShareToken(): string {
  return crypto.randomBytes(12).toString("base64url");
}

/** Teachers (and staff) may publish shares on the book page or to their classes. */
export function canPublish(user: { role: string }): boolean {
  return isTeacher(user.role);
}

const TEACHER_SQL = `u.role IN (${TEACHING_ROLES.map((r) => `'${r}'`).join(", ")})`;

const SELECT_SHARE = `
  SELECT s.id, s.token, s.owner_id, u.name AS owner_name, s.volume_id, b.slug AS book_slug,
         s.page_from, s.page_to, s.kinds, s.title, s.published, s.class_id, c.name AS class_name, s.created_at
    FROM annotation_shares s
    JOIN users u ON u.id = s.owner_id
    LEFT JOIN classes c ON c.id = s.class_id
    JOIN book_volumes v ON v.id = s.volume_id
    JOIN books b ON b.id = v.book_id`;

type Row = {
  id: number;
  token: string;
  owner_id: number;
  owner_name: string;
  volume_id: number;
  book_slug: string;
  page_from: number | null;
  page_to: number | null;
  kinds: ShareKinds;
  title: string | null;
  published: boolean;
  class_id: number | null;
  class_name: string | null;
  created_at: Date;
};

function toInfo(r: Row): ShareInfo {
  return {
    id: r.id,
    token: r.token,
    ownerId: r.owner_id,
    ownerName: r.owner_name,
    volumeId: r.volume_id,
    bookSlug: r.book_slug,
    pageFrom: r.page_from,
    pageTo: r.page_to,
    kinds: r.kinds,
    title: r.title,
    published: r.published,
    classId: r.class_id,
    className: r.class_name,
    createdAt: r.created_at.toISOString(),
  };
}

/** An active (not stopped) share by its link token. */
export async function getShare(token: string): Promise<ShareInfo | null> {
  if (!/^[\w-]{8,40}$/.test(token)) return null;
  const { rows } = await pool.query<Row>(`${SELECT_SHARE} WHERE s.token = $1 AND s.revoked_at IS NULL`, [token]);
  return rows[0] ? toInfo(rows[0]) : null;
}

export async function listMyShares(ownerId: number, volumeId: number): Promise<ShareInfo[]> {
  const { rows } = await pool.query<Row>(
    `${SELECT_SHARE} WHERE s.owner_id = $1 AND s.volume_id = $2 AND s.revoked_at IS NULL ORDER BY s.created_at DESC`,
    [ownerId, volumeId]
  );
  return rows.map(toInfo);
}

/** Teachers' shares published on the book page (only while the teacher is still approved). */
export async function listPublishedShares(volumeIds: number[]): Promise<ShareInfo[]> {
  if (!volumeIds.length) return [];
  const { rows } = await pool.query<Row>(
    `${SELECT_SHARE}
      WHERE s.volume_id = ANY($1::int[]) AND s.published AND s.class_id IS NULL AND s.revoked_at IS NULL
        AND ${TEACHER_SQL}
      ORDER BY s.created_at DESC`,
    [volumeIds]
  );
  return rows.map(toInfo);
}

/** Shares sent to the classes this user belongs to (while their teacher still teaches). */
export async function listClassShares(userId: number, volumeIds: number[]): Promise<ShareInfo[]> {
  if (!volumeIds.length) return [];
  const { rows } = await pool.query<Row>(
    `${SELECT_SHARE}
      WHERE s.volume_id = ANY($2::int[]) AND s.revoked_at IS NULL AND ${TEACHER_SQL}
        AND s.class_id IN (SELECT class_id FROM class_members WHERE user_id = $1)
      ORDER BY s.created_at DESC`,
    [userId, volumeIds]
  );
  return rows.map(toInfo);
}

/** A class share opens only for the class's members and its owner; other shares for anyone with the link. */
export async function canViewShare(share: ShareInfo, userId: number | null): Promise<boolean> {
  if (share.classId == null) return true;
  if (userId == null) return false;
  if (share.ownerId === userId) return true;
  const { rowCount } = await pool.query(
    `SELECT 1 FROM class_members m, users u
      WHERE m.class_id = $1 AND m.user_id = $2 AND u.id = $3 AND ${TEACHER_SQL}`,
    [share.classId, userId, share.ownerId]
  );
  return Boolean(rowCount);
}

/** The owner's current (live) annotations inside the share's scope. */
export async function getShareItems(share: ShareInfo): Promise<unknown[]> {
  const conds = ["user_id = $1", "volume_id = $2", "deleted = false"];
  const params: unknown[] = [share.ownerId, share.volumeId];
  if (share.pageFrom != null) {
    params.push(share.pageFrom);
    conds.push(`page >= $${params.length}`);
  }
  if (share.pageTo != null) {
    params.push(share.pageTo);
    conds.push(`page <= $${params.length}`);
  }
  if (share.kinds === "marks") conds.push(`data->>'kind' = 'stroke'`);
  if (share.kinds === "notes") conds.push(`data->>'kind' = 'note'`);
  const { rows } = await pool.query<{ data: unknown }>(
    `SELECT data FROM annotations WHERE ${conds.join(" AND ")} ORDER BY page LIMIT 20000`,
    params
  );
  return rows.map((r) => r.data);
}
