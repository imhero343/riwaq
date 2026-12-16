"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  ExternalLink,
  GitBranch,
  Layers,
  LayoutDashboard,
  LogOut,
  Plus,
  Users,
  ClipboardCheck,
  MessageSquareWarning, GraduationCap, Settings2, Building2 } from "lucide-react";
import { RiwaqLogo } from "@/components/riwaq-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useI18n } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

export function AdminShell({
  userName,
  children,
}: {
  userName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();

  const adminLinks = [
    { href: "/admin", label: t.admin.navOverview, icon: LayoutDashboard, exact: true },
    { href: "/admin/tree", label: t.admin.navTree, icon: GitBranch, exact: false },
    { href: "/admin/books", label: t.admin.navBooks, icon: BookOpen, exact: false },
    { href: "/admin/scholars", label: "المؤلفون والأساتذة", icon: Users, exact: false },
    { href: "/admin/taxonomy", label: t.admin.navSciences, icon: Layers, exact: false },
    { href: "/admin/students", label: "الحسابات", icon: GraduationCap, exact: false },
    { href: "/admin/institutions", label: "المؤسسات", icon: Building2, exact: false },
    { href: "/admin/reviewers", label: "مراجعة الأساتذة", icon: ClipboardCheck, exact: false },
    { href: "/admin/notes", label: "ملاحظات المراجعة", icon: MessageSquareWarning, exact: false },
    { href: "/admin/settings", label: "إعدادات الموقع", icon: Settings2, exact: false },
  ];

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-[var(--canvas)] text-[var(--text-main)] flex flex-col">
      <header
        className="sticky top-0 z-40 text-white border-b border-white/10"
        style={{ backgroundColor: "var(--navy)" }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/admin">
              <RiwaqLogo size="sm" lightText />
            </Link>
            <span className="hidden sm:inline-block px-3 py-1 rounded-full text-xs bg-white/10 text-[#DFD0A8]">
              {t.admin.panelBadge}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/tree"
              className="hidden md:inline-flex px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white items-center gap-1.5 transition"
            >
              <GitBranch className="w-3.5 h-3.5 text-[#DFD0A8]" />
              <span>{t.admin.treeBuilderBtn}</span>
            </Link>
            <Link
              href="/admin/books/new"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-95 transition"
              style={{ backgroundColor: "var(--gold)" }}
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t.admin.newBookBtn}</span>
            </Link>
            <Link
              href="/"
              className="px-3 py-2 rounded-xl text-xs font-medium bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.admin.viewSiteBtn}</span>
            </Link>
            <LanguageSwitcher variant="navy" compact />
            <ThemeToggle className="!bg-white/10 !border-white/15 !text-white" />
            <button
              type="button"
              onClick={logout}
              title={t.admin.logout}
              aria-label={t.admin.logout}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-red-500/30 flex items-center justify-center transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-3 space-y-4">
          <div className="riwaq-card p-4 space-y-2">
            <div className="px-3 py-2 text-xs text-[var(--text-muted)]">
              {t.admin.welcome}{" "}
              <strong className="text-[var(--text-main)]">{userName}</strong>
            </div>
            {adminLinks.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-full px-4 py-3 flex items-center justify-between text-sm font-medium transition",
                    active
                      ? "bg-[var(--gold)] text-white"
                      : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: active ? "#FFFFFF" : "var(--gold-dot)",
                      }}
                    />
                    <span>{item.label}</span>
                  </div>
                  <item.icon className="w-4 h-4 opacity-80" />
                </Link>
              );
            })}
          </div>
        </aside>

        <main className="lg:col-span-9 space-y-6">{children}</main>
      </div>
    </div>
  );
}
