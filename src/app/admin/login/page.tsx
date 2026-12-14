"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Lock, Mail } from "lucide-react";
import { RiwaqLogo } from "@/components/riwaq-logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useI18n } from "@/components/i18n-provider";

export default function AdminLoginPage() {
  const router = useRouter();
  const { isRtl, t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t.admin.loginFailed);
        return;
      }
      // Teachers who review content land in their own area.
      router.push(data.user?.role === "reviewer" ? "/review" : "/admin");
      router.refresh();
    } catch {
      setError(t.admin.serverError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-[var(--canvas)]">
      <div className="w-full max-w-md space-y-4">
        <div className="flex justify-end">
          <LanguageSwitcher />
        </div>

        <div className="riwaq-card p-7 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center gap-3">
            <RiwaqLogo size="lg" showText={false} />
            <div>
              <h1 className="text-2xl font-bold text-[var(--text-main)]">
                {t.admin.loginTitle}
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {t.admin.loginSubtitle}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-main)] block">
                {t.admin.emailLabel}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--gold)] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full riwaq-pill rounded-2xl ps-10 pe-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
                  dir="ltr"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-main)] block">
                {t.admin.passwordLabel}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--gold)] absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full riwaq-pill rounded-2xl ps-10 pe-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
                  dir="ltr"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-2xl px-4 py-3 text-xs font-medium bg-red-500/10 text-red-600 border border-red-500/20">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl text-sm font-semibold text-white transition cursor-pointer disabled:opacity-60 hover:opacity-95"
              style={{ backgroundColor: "var(--gold)" }}
            >
              {loading ? t.admin.signingIn : t.admin.signInBtn}
            </button>
          </form>

          <div className="pt-4 border-t border-[var(--border-soft)] flex items-center justify-between text-xs text-[var(--text-muted)]">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-[var(--gold-dark)] hover:underline"
            >
              {isRtl ? (
                <ArrowRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowLeft className="w-3.5 h-3.5" />
              )}
              <span>{t.admin.backToSite}</span>
            </Link>
            <span>{t.admin.adminFooterNote}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
