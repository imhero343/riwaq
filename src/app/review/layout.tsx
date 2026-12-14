import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentReviewer } from "@/lib/review";
import { RiwaqLogo } from "@/components/riwaq-logo";
import { ReviewLogoutButton } from "@/components/review/review-logout-button";

export const dynamic = "force-dynamic";

export default async function ReviewLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentReviewer();
  if (!user) redirect("/admin/login");

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--canvas)] text-[var(--text-main)]">
      <header className="sticky top-0 z-40 bg-[var(--surface)]/95 backdrop-blur border-b border-[var(--border-soft)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/review" className="shrink-0">
              <RiwaqLogo size="sm" />
            </Link>
            <span className="hidden sm:inline text-sm font-semibold text-[var(--gold-dark)]">مراجعة المحتوى</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-[var(--text-muted)] truncate max-w-[40vw]">{user.name}</span>
            {(user.role === "admin" || user.role === "editor") && (
              <Link href="/admin" className="text-[var(--gold-dark)] font-semibold hover:underline">
                لوحة التحكم
              </Link>
            )}
            <ReviewLogoutButton />
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
