import { pool } from "@/db";

/** Institutions (a hawza or an Islamic college): managers see their teachers and ask the admin for changes. */

export interface InstitutionTeacher {
  id: number;
  name: string;
  phone: string;
  role: string;
  city: string | null;
  classes: number;
  students: number;
}

export async function listInstitutionTeachers(institutionId: number): Promise<InstitutionTeacher[]> {
  const { rows } = await pool.query<{
    id: number;
    name: string;
    phone: string | null;
    role: string;
    city: string | null;
    classes: number;
    students: number;
  }>(
    `SELECT u.id, u.name, u.phone, u.role, u.city,
            (SELECT count(*)::int FROM classes c WHERE c.teacher_id = u.id) AS classes,
            (SELECT count(DISTINCT m.user_id)::int FROM class_members m JOIN classes c ON c.id = m.class_id
              WHERE c.teacher_id = u.id) AS students
       FROM users u
      WHERE u.institution_id = $1 AND u.role IN ('teacher', 'reviewer')
      ORDER BY u.name`,
    [institutionId]
  );
  return rows.map((r) => ({ ...r, phone: r.phone ?? "" }));
}

export interface InstitutionRequestRow {
  id: number;
  institutionId: number;
  institutionName: string;
  kind: "add" | "remove";
  targetId: number;
  targetName: string;
  targetPhone: string;
  targetRole: string;
  requesterName: string | null;
  note: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

export async function listInstitutionRequests(opts: {
  institutionId?: number;
  status?: "pending";
  limit?: number;
}): Promise<InstitutionRequestRow[]> {
  const conds: string[] = [];
  const params: unknown[] = [];
  if (opts.institutionId) {
    params.push(opts.institutionId);
    conds.push(`r.institution_id = $${params.length}`);
  }
  if (opts.status) {
    params.push(opts.status);
    conds.push(`r.status = $${params.length}`);
  }
  params.push(opts.limit ?? 50);
  const { rows } = await pool.query<{
    id: number;
    institution_id: number;
    institution_name: string;
    kind: "add" | "remove";
    target_id: number;
    target_name: string;
    target_phone: string | null;
    target_role: string;
    requester_name: string | null;
    note: string | null;
    status: "pending" | "approved" | "rejected";
    created_at: Date;
  }>(
    `SELECT r.id, r.institution_id, i.name AS institution_name, r.kind, t.id AS target_id, t.name AS target_name,
            t.phone AS target_phone, t.role AS target_role, q.name AS requester_name, r.note, r.status, r.created_at
       FROM institution_requests r
       JOIN institutions i ON i.id = r.institution_id
       JOIN users t ON t.id = r.target_user_id
       LEFT JOIN users q ON q.id = r.requested_by
      ${conds.length ? `WHERE ${conds.join(" AND ")}` : ""}
      ORDER BY (r.status = 'pending') DESC, r.created_at DESC
      LIMIT $${params.length}`,
    params
  );
  return rows.map((r) => ({
    id: r.id,
    institutionId: r.institution_id,
    institutionName: r.institution_name,
    kind: r.kind,
    targetId: r.target_id,
    targetName: r.target_name,
    targetPhone: r.target_phone ?? "",
    targetRole: r.target_role,
    requesterName: r.requester_name,
    note: r.note,
    status: r.status,
    createdAt: r.created_at.toISOString(),
  }));
}
