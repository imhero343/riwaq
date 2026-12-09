"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  GitBranch,
  Home,
  Menu,
  Search,
  Settings,
  X,
} from "lucide-react";
import { RiwaqLogo } from "./riwaq-logo";
import { ThemeToggle } from "./theme-toggle";
import { LanguageSwitcher } from "./language-switcher";
import { useI18n } from "./i18n-provider";
import { cn } from "@/lib/utils";

export function SiteShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (pathname.startsWith("/admin")) {
    return <>{children}</>;
  }

  const navItems = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/tree", label: t.nav.tree, icon: GitBranch },
    { href: "/sciences", label: t.nav.sciences, icon: BookOpen },
    { href: "/search", label: t.nav.search, icon: Search },
  ];

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(href + "/");

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--canvas)] text-[var(--text-main)]">
      {/* Desktop & Tablet Top Navigation */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-[var(--surface)]/92 border-b border-[var(--border-soft)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-3">
          <Link href="/" className="hover:opacity-90 transition shrink-0">
            <RiwaqLogo size="sm" />
          </Link>

          <nav
            className="hidden md:flex items-center gap-1.5"
            aria-label={t.nav.mainNavLabel}
          >
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "px-4 py-2 rounded-full text-sm font-medium transition flex items-center gap-2",
                    active
                      ? "bg-[var(--gold)] text-white shadow-xs"
                      : "text-[var(--text-main)] hover:bg-[var(--pill)]"
                  )}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <ThemeToggle />
            <Link
              href="/admin"
              title={t.nav.adminPanel}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-medium riwaq-pill hover:border-[var(--gold)] transition"
            >
              <Settings className="w-4 h-4 text-[var(--gold)]" />
              <span>{t.nav.admin}</span>
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t.nav.openMenu}
              className="w-10 h-10 rounded-2xl flex items-center justify-center riwaq-pill hover:border-[var(--gold)] transition cursor-pointer"
            >
              <Menu className="w-5 h-5 text-[var(--text-main)]" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-24 md:pb-12">{children}</main>

      {/* Signature Royal Navy Footer */}
      <footer
        className="mt-10 pb-24 md:pb-10 pt-12 text-white"
        style={{ backgroundColor: "var(--navy)" }}
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/10">
            <div className="md:col-span-6 space-y-4">
              <RiwaqLogo size="md" lightText />
              <p className="text-sm text-[#B8C7DC] leading-relaxed max-w-md">
                {t.footer.about}
              </p>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="font-bold text-white text-sm">{t.footer.browse}</h3>
              <ul className="space-y-2 text-sm text-[#B8C7DC]">
                <li>
                  <Link href="/tree" className="hover:text-white transition">
                    {t.footer.treeLink}
                  </Link>
                </li>
                <li>
                  <Link href="/sciences" className="hover:text-white transition">
                    {t.footer.sciencesLink}
                  </Link>
                </li>
                <li>
                  <Link href="/search" className="hover:text-white transition">
                    {t.footer.searchLink}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="font-bold text-white text-sm">{t.footer.adminTitle}</h3>
              <ul className="space-y-2 text-sm text-[#B8C7DC]">
                <li>
                  <Link href="/admin/tree" className="hover:text-white transition">
                    {t.footer.treeBuilderLink}
                  </Link>
                </li>
                <li>
                  <Link href="/admin/books" className="hover:text-white transition">
                    {t.footer.booksAdminLink}
                  </Link>
                </li>
                <li>
                  <Link href="/admin" className="hover:text-white transition">
                    {t.footer.dashboardLink}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#94A8C4]">
            <span>
              © {new Date().getFullYear()} {t.footer.copyright}
            </span>
            <span>{t.footer.motto}</span>
          </div>
        </div>
      </footer>

      {/* Signature Slide-Out Side Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-start">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[86%] max-w-sm h-full bg-[var(--surface)] border-e border-[var(--border-soft)] p-6 flex flex-col justify-between overflow-y-auto shadow-2xl">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-2">
                <RiwaqLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label={t.nav.closeMenu}
                  className="w-9 h-9 rounded-xl flex items-center justify-center riwaq-pill cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2.5">
                {[
                  ...navItems,
                  { href: "/admin/tree", label: t.nav.treeBuilder, icon: GitBranch },
                  { href: "/admin", label: t.nav.adminFull, icon: Settings },
                ].map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={cn(
                        "rounded-full px-5 py-3.5 flex items-center justify-between text-sm font-medium transition",
                        active
                          ? "bg-[var(--gold)] text-white"
                          : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: active ? "#FFFFFF" : "var(--gold-dot)",
                          }}
                        />
                        <span>{item.label}</span>
                      </div>
                      <item.icon className="w-4 h-4 opacity-70" />
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="pt-6 border-t border-[var(--border-soft)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-muted)]">{t.nav.language}</span>
                <LanguageSwitcher />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[var(--text-muted)]">
                  {t.nav.readingTheme}
                </span>
                <ThemeToggle />
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Signature Dark Charcoal Mobile Bottom Dock */}
      <nav
        aria-label={t.nav.mobileNavLabel}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 px-3 py-2.5 border-t border-white/10"
        style={{ backgroundColor: "var(--nav-charcoal)" }}
      >
        <div className="max-w-md mx-auto flex items-center justify-around">
          {[
            { href: "/", label: t.nav.home, icon: Home },
            { href: "/search", label: t.nav.searchShort, icon: Search },
            { href: "/tree", label: t.nav.treeShort, icon: GitBranch },
            { href: "/sciences", label: t.nav.sciencesShort, icon: BookOpen },
          ].map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                className="w-12 h-11 rounded-2xl flex items-center justify-center transition"
                style={{
                  backgroundColor: active ? "var(--nav-active-bg)" : "transparent",
                  color: active ? "var(--nav-active-fg)" : "#9A9AA2",
                }}
              >
                <item.icon className="w-5 h-5" />
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={t.nav.menu}
            className="w-12 h-11 rounded-2xl flex items-center justify-center text-[#9A9AA2] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </nav>
    </div>
  );
}
