import { asc, isNull } from "drizzle-orm";
import { db, pool } from "@/db";
import { curriculumNodes } from "@/db/schema";
import { countryName } from "@/lib/student";
import { listInstitutionRequests } from "@/lib/institutions";
import { InstitutionsManager } from "@/components/admin/institutions-manager";

export const dynamic = "force-dynamic";

export default async function AdminInstitutionsPage() {
  const [{ rows }, requests, hawzas] = await Promise.all([
    pool.query<{
      id: number;
      name: string;
      kind: "hawza" | "college";
      country: string | null;
      city: string | null;
      hawza_node_id: number | null;
      managers: string[] | null;
      teachers: number;
    }>(
      `SELECT i.id, i.name, i.kind, i.country, i.city, i.hawza_node_id,
              (SELECT array_agg(u.name ORDER BY u.name) FROM users u WHERE u.institution_id = i.id AND u.role = 'manager') AS managers,
              (SELECT count(*)::int FROM users u WHERE u.institution_id = i.id AND u.role IN ('teacher', 'reviewer')) AS teachers
         FROM institutions i
        ORDER BY i.name`
    ),
    listInstitutionRequests({ limit: 60 }),
    db
      .select({ id: curriculumNodes.id, name: curriculumNodes.name })
      .from(curriculumNodes)
      .where(isNull(curriculumNodes.parentId))
      .orderBy(asc(curriculumNodes.sortOrder)),
  ]);

  return (
    <InstitutionsManager
      institutions={rows.map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.kind,
        country: r.country ?? "",
        countryLabel: countryName(r.country),
        city: r.city ?? "",
        hawzaNodeId: r.hawza_node_id,
        managers: r.managers ?? [],
        teachers: r.teachers,
      }))}
      requests={requests}
      hawzas={hawzas}
    />
  );
}
