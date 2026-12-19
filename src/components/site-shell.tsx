"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Download,
  FolderDown,
  GitBranch,
  Home,
  Info,
  Menu,
  MessageCircle,
  Phone,
  Search,
  Settings,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { RiwaqLogo } from "./riwaq-logo";
import { ThemeToggle } from "./theme-toggle";
import { LanguageSwitcher } from "./language-switcher";
import { useI18n } from "./i18n-provider";
import { OPEN_INSTALL_EVENT } from "./pwa-manager";
import { ACCOUNT_MESSAGES } from "@/lib/account-i18n";
import { ABOUT_MESSAGES } from "@/lib/about-i18n";
import { telHref, whatsappHref, type ContactInfo } from "@/lib/contact";
import { cn } from "@/lib/utils";
import {
  listOfflineMedia,
  OFFLINE_MEDIA_CHANGED_EVENT,
} from "@/lib/offline-media";

export function SiteShell({
  children,
  account = null,
  contact,
}: {
  children: React.ReactNode;
  /** The signed-in user, if any; admin links only show for staff. */
  account?: { name: string; isStaff: boolean } | null;
  contact?: ContactInfo;
}) {
  const showAdminLinks = Boolean(account?.isStaff);
  const pathname = usePathname();
  const { t, locale } = useI18n();
  const accountT = ACCOUNT_MESSAGES[locale];
  const aboutT = ABOUT_MESSAGES[locale];
  const accountHref = account ? "/account" : "/login";
  const accountLabel = account ? accountT.account : accountT.login;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [downloadsCount, setDownloadsCount] = useState(0);
  const [installed, setInstalled] = useState(true);

  useEffect(() => {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    setInstalled(
      window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true
    );
  }, []);

  useEffect(() => {
    const sync = () => setDownloadsCount(listOfflineMedia().length);
    sync();
    window.addEventListener(OFFLINE_MEDIA_CHANGED_EVENT, sync);
    return () => window.removeEventListener(OFFLINE_MEDIA_CHANGED_EVENT, sync);
  }, []);

  // The book reader is full-screen (no header, footer or bottom bar).
  if (pathname.startsWith("/admin") || pathname.startsWith("/review") || /^\/books\/[^/]+\/read$/.test(pathname)) {
    return <>{children}</>;
  }

  // Top bar: four short links. The drawer ("more") also lists downloads and search.
  const primaryNav = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/tree", label: t.nav.treeShort, icon: GitBranch },
    { href: "/sciences", label: t.nav.sciencesShort, icon: BookOpen },
    { href: "/scholars", label: t.nav.scholarsShort, icon: Users },
  ];
  const navItems = [
    ...primaryNav,
    { href: "/downloads", label: t.nav.downloads, icon: FolderDown },
    { href: "/search", label: t.nav.search, icon: Search },
    { href: "/about", label: aboutT.aboutLink, icon: Info },
  ];

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(href + "/");

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--canvas)] text-[var(--text-main)]">
      {/* Clean Student-Focused Top Navigation */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-[var(--surface)]/92 border-b border-[var(--border-soft)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-18 flex items-center justify-between gap-3">
          <Link href="/" className="hover:opacity-90 transition shrink-0">
            <RiwaqLogo size="sm" />
          </Link>

          <nav
            className="hidden md:flex items-center gap-1"
            aria-label={t.nav.mainNavLabel}
          >
            {primaryNav.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "px-3.5 py-2 rounded-xl text-sm font-medium transition whitespace-nowrap",
                    active
                      ? "bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold"
                      : "text-[var(--text-main)] hover:bg-[var(--pill)]"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/search"
              aria-label={t.nav.search}
              title={t.nav.search}
              className={cn(
                "flex w-10 h-10 rounded-2xl items-center justify-center riwaq-pill hover:border-[var(--gold)] transition",
                // The search page has its own search box; drop the duplicate icon there on phones.
                isActive("/search") && "border-[var(--gold)] text-[var(--gold-dark)] max-sm:hidden"
              )}
            >
              <Search className="w-[18px] h-[18px]" aria-hidden />
            </Link>
            <Link
              href={accountHref}
              aria-label={accountLabel}
              title={account ? account.name : accountLabel}
              className={cn(
                "flex h-10 rounded-2xl items-center justify-center gap-2 riwaq-pill hover:border-[var(--gold)] transition",
                account ? "w-10" : "px-3 text-sm font-semibold",
                (isActive("/account") || isActive("/login") || isActive("/register")) && "border-[var(--gold)] text-[var(--gold-dark)]"
              )}
            >
              {account ? (
                <span className="text-sm font-bold text-[var(--gold-dark)]" aria-hidden>
                  {account.name.trim().charAt(0)}
                </span>
              ) : (
                <>
                  <UserRound className="w-[18px] h-[18px]" aria-hidden />
                  <span className="hidden sm:inline">{accountLabel}</span>
                </>
              )}
            </Link>
            {/* On phones these live in the "more" drawer to keep the header to logo + search */}
            <div className="hidden md:flex items-center gap-2">
              <LanguageSwitcher compact />
              <ThemeToggle />
            </div>
            {/* Desktop drawer trigger only — mobile uses the labeled bottom dock "More" button */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t.nav.openMenu}
              className="relative hidden md:flex w-10 h-10 rounded-2xl items-center justify-center riwaq-pill hover:border-[var(--gold)] transition cursor-pointer"
            >
              <Menu className="w-5 h-5 text-[var(--text-main)]" />
              {downloadsCount > 0 && (
                <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-emerald-500" aria-hidden />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* The footer already leaves room for the mobile bottom bar (pb-28), so main needs little. */}
      <main className="flex-1 pb-6 md:pb-12">{children}</main>

      {/* Signature Royal Navy Footer */}
      <footer
        className="mt-10 pb-28 md:pb-10 pt-12 text-white"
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
                  <Link href="/scholars" className="hover:text-white transition">
                    {t.nav.scholarsShort}
                  </Link>
                </li>
                <li>
                  <Link href="/downloads" className="hover:text-white transition">
                    {t.nav.downloads}
                  </Link>
                </li>
                <li>
                  <Link href="/search" className="hover:text-white transition">
                    {t.footer.searchLink}
                  </Link>
                </li>
                <li>
                  <Link href="/about" className="hover:text-white transition">
                    {aboutT.aboutLink}
                  </Link>
                </li>
              </ul>
              {(contact?.whatsapp || contact?.phone) && (
                <div className="pt-2 flex flex-wrap gap-2">
                  {contact.whatsapp && (
                    <a
                      href={whatsappHref(contact.whatsapp)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden />
                      {aboutT.whatsapp}
                    </a>
                  )}
                  {contact.phone && (
                    <a
                      href={telHref(contact.phone)}
                      className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <Phone className="w-3.5 h-3.5" aria-hidden />
                      {aboutT.call}
                    </a>
                  )}
                </div>
              )}
            </div>

            {showAdminLinks && (
            <div className="md:col-span-3 space-y-3">
              <h3 className="font-bold text-white text-sm">{t.footer.adminTitle}</h3>
              <ul className="space-y-2 text-sm text-[#B8C7DC]">
                <li>
                  <Link href="/admin" className="hover:text-white transition">
                    {t.footer.dashboardLink}
                  </Link>
                </li>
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
              </ul>
            </div>
            )}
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

              <Link
                href={accountHref}
                onClick={() => setDrawerOpen(false)}
                className="rounded-2xl px-4 py-3 flex items-center gap-3 riwaq-pill-soft hover:border-[var(--gold)] transition"
              >
                <span className="w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--gold-soft)] text-[var(--gold-dark)] font-bold shrink-0">
                  {account ? account.name.trim().charAt(0) : <UserRound className="w-4 h-4" aria-hidden />}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold truncate">{account ? account.name : accountLabel}</span>
                  {account && <span className="block text-[11px] text-[var(--text-muted)]">{accountT.account}</span>}
                </span>
              </Link>

              <div className="space-y-2.5">
                {navItems.map((item) => {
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
                        {item.href === "/downloads" && downloadsCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                            {downloadsCount}
                          </span>
                        )}
                      </div>
                      <item.icon className="w-4 h-4 opacity-70" aria-hidden />
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-[var(--border-soft)] space-y-3.5">
              {!installed && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    window.dispatchEvent(new Event(OPEN_INSTALL_EVENT));
                  }}
                  className="w-full rounded-2xl px-4 py-3 text-sm font-semibold text-white flex items-center justify-between gap-2 cursor-pointer hover:opacity-95"
                  style={{ backgroundColor: "var(--gold)" }}
                >
                  <span>{t.pwa.installMenu}</span>
                  <Download className="w-4 h-4" aria-hidden />
                </button>
              )}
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
              {showAdminLinks && (
              <Link
                href="/admin"
                onClick={() => setDrawerOpen(false)}
                className="w-full rounded-2xl px-4 py-2.5 text-xs font-medium riwaq-pill-soft text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--gold)] transition flex items-center justify-between"
              >
                <span>{t.nav.adminFull}</span>
                <Settings className="w-4 h-4 text-[var(--gold)]" />
              </Link>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Labeled Charcoal Mobile Bottom Dock with Safe Area Inset */}
      <nav
        aria-label={t.nav.mobileNavLabel}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t border-white/10 shadow-2xl"
        style={{ backgroundColor: "var(--nav-charcoal)" }}
      >
        <div className="max-w-md mx-auto grid grid-cols-5 gap-1">
          {[
            { href: "/", label: t.nav.home, icon: Home },
            { href: "/tree", label: t.nav.treeShort, icon: GitBranch },
            { href: "/sciences", label: t.nav.sciencesShort, icon: BookOpen },
            { href: "/search", label: t.nav.searchShort, icon: Search },
          ].map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="py-1.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition"
                style={{
                  backgroundColor: active ? "var(--nav-active-bg)" : "transparent",
                  color: active ? "var(--nav-active-fg)" : "#A6A6AE",
                }}
              >
                <item.icon className="w-[19px] h-[19px]" />
                <span className="text-[10px] font-medium leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            className="py-1.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[#A6A6AE] hover:text-white cursor-pointer transition"
          >
            <Menu className="w-[19px] h-[19px]" />
            <span className="text-[10px] font-medium leading-tight truncate max-w-full">
              {t.nav.more}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
