import Link from "next/link";
import { and, asc, desc, eq, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { curriculumNodes, institutions, users } from "@/db/schema";
import { ASSIGNABLE_ROLES, isAssignableRole, ROLE_LABELS } from "@/lib/roles";
import { getCurrentAdmin } from "@/lib/auth";
import { countryName } from "@/lib/student";
import { StudentsManager } from "@/components/admin/students-manager";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; country?: string; teacher?: string; role?: string; institution?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const country = sp.country ?? "";
  const teacherPending = sp.teacher === "pending";
  const role = isAssignableRole(sp.role) ? sp.role : "";
  const institution = Number(sp.institution) || 0;
  const page = Math.max(1, Number(sp.page) || 1);

  // Site accounts (signed up with a phone), including ones made editor/admin here.
  const members = and(inArray(users.role, [...ASSIGNABLE_ROLES]), isNotNull(users.phone)) as SQL;
  const conds: SQL[] = [role ? eq(users.role, role) : members];
  if (q) {
    const digits = q.replace(/[^\d]/g, "");
    const byName = ilike(users.name, `%${q}%`);
    conds.push(digits.length >= 4 ? (or(byName, ilike(users.phone, `%${digits.replace(/^0+/, "")}%`)) as SQL) : byName);
  }
  if (country) conds.push(eq(users.country, country));
  if (institution) conds.push(eq(users.institutionId, institution));
  if (teacherPending) conds.push(eq(users.teacherStatus, "pending"));
  const where = and(...conds);

  const hawza = alias(curriculumNodes, "hawza");
  const stage = alias(curriculumNodes, "stage");
  const [rows, [{ total }], [{ pending }], countryRows, roleRows, institutionRows] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        phone: users.phone,
        gender: users.gender,
        country: users.country,
        city: users.city,
        hawzaName: hawza.name,
        hawzaOther: users.hawzaOther,
        stageName: stage.name,
        teacherStatus: users.teacherStatus,
        role: users.role,
        institutionId: users.institutionId,
        institutionName: institutions.name,
        createdAt: users.createdAt,
      })
      .from(users)
      .leftJoin(institutions, eq(institutions.id, users.institutionId))
      .leftJoin(hawza, eq(hawza.id, users.hawzaNodeId))
      .leftJoin(stage, eq(stage.id, users.stageNodeId))
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ total: sql<number>`count(*)::int` }).from(users).where(where),
    db
      .select({ pending: sql<number>`count(*)::int` })
      .from(users)
      .where(and(eq(users.role, "student"), eq(users.teacherStatus, "pending"))),
    db
      .select({ country: users.country, n: sql<number>`count(*)::int` })
      .from(users)
      .where(members)
      .groupBy(users.country)
      .orderBy(desc(sql`count(*)`)),
    db
      .select({ role: users.role, n: sql<number>`count(*)::int` })
      .from(users)
      .where(members)
      .groupBy(users.role),
    db.select({ id: institutions.id, name: institutions.name }).from(institutions).orderBy(asc(institutions.name)),
  ]);
  const roleCount = new Map(roleRows.map((r) => [r.role, r.n]));

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = {
      q: q || undefined,
      country: country || undefined,
      teacher: teacherPending ? "pending" : undefined,
      role: role || undefined,
      institution: institution ? String(institution) : undefined,
      ...patch,
    };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "";
  };
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">الحسابات</h1>
          <p className="text-sm text-[var(--text-muted)]">{total} حساب</p>
        </div>
        <Link
          href={`/admin/students${qs({ teacher: teacherPending ? undefined : "pending", page: undefined })}`}
          className={`h-10 px-4 rounded-2xl text-sm font-semibold inline-flex items-center gap-2 ${
            teacherPending ? "bg-[var(--gold)] text-white" : "riwaq-pill"
          }`}
        >
          طلبات الأساتذة
          {pending > 0 && (
            <span className="min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[11px] font-bold inline-flex items-center justify-center">
              {pending}
            </span>
          )}
        </Link>
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="نوع الحساب">
        {[["", "الكل"], ...ASSIGNABLE_ROLES.map((r) => [r, ROLE_LABELS[r]])].map(([value, label]) => {
          const active = role === value;
          const n = value ? (roleCount.get(value) ?? 0) : [...roleCount.values()].reduce((x, y) => x + y, 0);
          return (
            <Link
              key={value || "all"}
              href={`/admin/students${qs({ role: value || undefined, page: undefined })}`}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                active ? "bg-[var(--navy)] text-white" : "riwaq-pill"
              }`}
            >
              {label}
              <span className={active ? "opacity-80" : "text-[var(--text-muted)]"}>{n}</span>
            </Link>
          );
        })}
      </nav>

      <form className="flex flex-wrap gap-2" action="/admin/students">
        <input
          name="q"
          defaultValue={q}
          placeholder="ابحث بالاسم أو رقم الهاتف"
          className="flex-1 min-w-56 riwaq-pill rounded-2xl h-11 px-4 text-sm focus:outline-none focus:border-[var(--gold)]"
        />
        <select name="country" defaultValue={country} className="riwaq-pill rounded-2xl h-11 px-3 text-sm cursor-pointer">
          <option value="">كل الدول</option>
          {countryRows
            .filter((r) => r.country)
            .map((r) => (
              <option key={r.country!} value={r.country!}>
                {countryName(r.country)} ({r.n})
              </option>
            ))}
        </select>
        {teacherPending && <input type="hidden" name="teacher" value="pending" />}
        {role && <input type="hidden" name="role" value={role} />}
        {institution > 0 && <input type="hidden" name="institution" value={institution} />}
        <button className="h-11 px-5 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold cursor-pointer">بحث</button>
      </form>

      <StudentsManager
        meId={(await getCurrentAdmin())?.id ?? 0}
        institutions={institutionRows}
        students={rows.map((r) => ({
          ...r,
          phone: r.phone ?? "",
          countryLabel: countryName(r.country),
          hawzaLabel: r.hawzaName ?? r.hawzaOther ?? null,
          createdAt: r.createdAt.toISOString(),
        }))}
      />

      {pages > 1 && (
        <nav className="flex items-center justify-center gap-2 text-sm">
          {page > 1 && (
            <Link href={`/admin/students${qs({ page: String(page - 1) })}`} className="riwaq-pill rounded-xl px-3 py-1.5">
              السابق
            </Link>
          )}
          <span className="text-[var(--text-muted)]">
            {page} / {pages}
          </span>
          {page < pages && (
            <Link href={`/admin/students${qs({ page: String(page + 1) })}`} className="riwaq-pill rounded-xl px-3 py-1.5">
              التالي
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
