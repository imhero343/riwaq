import Link from "next/link";
import { RiwaqLogo } from "@/components/riwaq-logo";
import { getServerLocale } from "@/lib/i18n-server";
import { MESSAGES } from "@/lib/i18n";

export default async function NotFound() {
  const locale = await getServerLocale();
  const t = MESSAGES[locale];

  return (
    <div className="max-w-lg mx-auto px-4 py-20 text-center">
      <div className="riwaq-card p-8 space-y-5 flex flex-col items-center">
        <RiwaqLogo size="lg" showText={false} />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[var(--text-main)]">
            {t.pwa.notFoundTitle}
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            {t.pwa.notFoundDesc}
          </p>
        </div>
        <Link
          href="/"
          className="px-6 py-2.5 rounded-2xl text-sm font-semibold text-white"
          style={{ backgroundColor: "var(--gold)" }}
        >
          {t.common.backHome}
        </Link>
      </div>
    </div>
  );
}
