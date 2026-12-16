import crypto from "crypto";
import { pool } from "@/db";

/** Classes: a teacher publishes annotations to the students who joined with the class code. */

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
export const CODE_LENGTH = 6;
export const MAX_CLASSES_PER_TEACHER = 60;
export const MAX_MEMBERS_PER_CLASS = 500;

export function newJoinCode(): string {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

/** Accepts "abc-234", Arabic/Persian digits and spaces; returns "ABC234" or null. */
export function normalizeJoinCode(raw: string): string | null {
  const ascii = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return ascii.length === CODE_LENGTH ? ascii : null;
}

export interface TeacherClass {
  id: number;
  name: string;
  joinCode: string;
  members: number;
  shares: number;
  createdAt: string;
}

export async function listTeacherClasses(teacherId: number): Promise<TeacherClass[]> {
  const { rows } = await pool.query<{
    id: number;
    name: string;
    join_code: string;
    members: number;
    shares: number;
    created_at: Date;
  }>(
    `SELECT c.id, c.name, c.join_code, c.created_at,
            (SELECT count(*)::int FROM class_members m WHERE m.class_id = c.id) AS members,
            (SELECT count(*)::int FROM annotation_shares s WHERE s.class_id = c.id AND s.revoked_at IS NULL) AS shares
       FROM classes c
      WHERE c.teacher_id = $1
      ORDER BY c.created_at DESC`,
    [teacherId]
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    joinCode: r.join_code,
    members: r.members,
    shares: r.shares,
    createdAt: r.created_at.toISOString(),
  }));
}

export interface JoinedClass {
  id: number;
  name: string;
  teacherName: string;
  shares: number;
}

export async function listJoinedClasses(userId: number): Promise<JoinedClass[]> {
  const { rows } = await pool.query<{ id: number; name: string; teacher_name: string; shares: number }>(
    `SELECT c.id, c.name, u.name AS teacher_name,
            (SELECT count(*)::int FROM annotation_shares s WHERE s.class_id = c.id AND s.revoked_at IS NULL) AS shares
       FROM class_members m
       JOIN classes c ON c.id = m.class_id
       JOIN users u ON u.id = c.teacher_id
      WHERE m.user_id = $1
      ORDER BY m.joined_at DESC`,
    [userId]
  );
  return rows.map((r) => ({ id: r.id, name: r.name, teacherName: r.teacher_name, shares: r.shares }));
}

/** The class if this teacher owns it. */
export async function getOwnClass(classId: number, teacherId: number) {
  if (!Number.isInteger(classId) || classId <= 0) return null;
  const { rows } = await pool.query<{ id: number; name: string; join_code: string }>(
    `SELECT id, name, join_code FROM classes WHERE id = $1 AND teacher_id = $2`,
    [classId, teacherId]
  );
  return rows[0] ?? null;
}
