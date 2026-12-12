export type ScholarRole = "author" | "teacher" | "both";

export interface ScholarCardView {
  id: number;
  slug: string;
  name: string;
  role: ScholarRole;
  title: string | null;
  era: string | null;
  hawza: string | null;
  bio: string | null;
  avatarPath: string | null;
  youtubeUrl: string | null;
  websiteUrl: string | null;
  isFeatured: boolean;
  sortOrder: number;
  authoredBooksCount: number;
  taughtBooksCount: number;
  videosCount: number;
  audiosCount?: number;
}

export const SCHOLAR_ROLE_LABELS: Record<ScholarRole, string> = {
  author: "مؤلف",
  teacher: "أستاذ مدرّس",
  both: "مؤلف وأستاذ",
};

export function normalizeScholarRole(role: string | null | undefined): ScholarRole {
  if (role === "teacher" || role === "both") return role;
  return "author";
}

export function slugifyScholarName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || `scholar-${Date.now()}`;
}
