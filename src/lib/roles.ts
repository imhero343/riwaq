/** Account roles. Everyone signs up as a student; the admin grants the others. */

export const MEMBER_ROLES = ["student", "teacher", "reviewer", "manager"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const ROLE_LABELS: Record<string, string> = {
  student: "طالب",
  teacher: "أستاذ",
  reviewer: "أستاذ مراجع",
  manager: "مسؤول مؤسسة",
  editor: "محرر",
  admin: "مشرف",
};

export function isMemberRole(v: unknown): v is MemberRole {
  return typeof v === "string" && (MEMBER_ROLES as readonly string[]).includes(v);
}

/** Teaching roles: may create classes and publish annotations. */
export const TEACHING_ROLES = ["teacher", "reviewer", "admin", "editor"] as const;

export function isTeacher(role: string | null | undefined): boolean {
  return !!role && (TEACHING_ROLES as readonly string[]).includes(role);
}

export function isStaffRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "editor";
}

export const INSTITUTION_KINDS = { hawza: "حوزة", college: "كلية إسلامية" } as const;
