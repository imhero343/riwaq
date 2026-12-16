import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { listInstitutionRequests, listInstitutionTeachers } from "@/lib/institutions";
import { InstitutionView } from "@/components/account/institution-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "مؤسستي", robots: { index: false } };

export default async function InstitutionPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login?next=/account/institution");
  const { rows } = await pool.query<{ id: number; name: string; kind: string; country: string | null }>(
    `SELECT i.id, i.name, i.kind, u.country FROM users u JOIN institutions i ON i.id = u.institution_id
      WHERE u.id = $1 AND u.role = 'manager'`,
    [me.id]
  );
  const inst = rows[0];
  if (!inst) notFound();
  const [teachers, requests] = await Promise.all([
    listInstitutionTeachers(inst.id),
    listInstitutionRequests({ institutionId: inst.id, limit: 40 }),
  ]);
  return (
    <InstitutionView
      institution={{ id: inst.id, name: inst.name, kind: inst.kind }}
      teachers={teachers}
      requests={requests.map((r) => ({
        id: r.id,
        kind: r.kind,
        targetId: r.targetId,
        targetName: r.targetName,
        status: r.status,
        createdAt: r.createdAt,
      }))}
      defaultCountry={inst.country ?? "IQ"}
    />
  );
}
