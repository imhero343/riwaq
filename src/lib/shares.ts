import crypto from "crypto";
import { pool } from "@/db";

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
  createdAt: string;
}

export function newShareToken(): string {
  return crypto.randomBytes(12).toString("base64url");
}

/** Teachers approved by the admin (and staff) may publish shares on the book page. */
export function canPublish(user: { role: string; teacherStatus: string | null }): boolean {
  return user.teacherStatus === "approved" || user.role === "admin" || user.role === "editor";
}

const SELECT_SHARE = `
  SELECT s.id, s.token, s.owner_id, u.name AS owner_name, s.volume_id, b.slug AS book_slug,
         s.page_from, s.page_to, s.kinds, s.title, s.published, s.created_at
    FROM annotation_shares s
    JOIN users u ON u.id = s.owner_id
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
      WHERE s.volume_id = ANY($1::int[]) AND s.published AND s.revoked_at IS NULL
        AND (u.teacher_status = 'approved' OR u.role IN ('admin', 'editor'))
      ORDER BY s.created_at DESC`,
    [volumeIds]
  );
  return rows.map(toInfo);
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
