import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { OfflineDownloadsManager } from "@/components/offline-downloads-manager";

export const metadata: Metadata = {
  title: "تنزيلاتي — الدروس المحفوظة بدون إنترنت",
  description:
    "استمع وشاهد الدروس الصوتية والمرئية الحوزوية المحفوظة داخل تطبيق رِواق بدون إنترنت.",
};

export default function DownloadsPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link
          href="/"
          className="inline-flex items-center gap-1 hover:text-[var(--gold-dark)]"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>الرئيسية</span>
        </Link>
        <span>/</span>
        <span className="text-[var(--text-main)] font-semibold">تنزيلاتي</span>
      </div>

      <OfflineDownloadsManager />
    </div>
  );
}
