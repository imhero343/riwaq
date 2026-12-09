"use client";

import Link from "next/link";
import { RefreshCw, WifiOff } from "lucide-react";
import { RiwaqLogo } from "@/components/riwaq-logo";

export default function OfflinePage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center">
      <div className="riwaq-card p-8 space-y-6 flex flex-col items-center">
        <RiwaqLogo size="lg" showText={false} />

        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: "var(--gold-soft)" }}
        >
          <WifiOff className="w-7 h-7 text-[var(--gold)]" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[var(--text-main)]">
            لا يوجد اتصال بالإنترنت
          </h1>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            هذه الصفحة غير محفوظة محلياً بعد. يمكنك تصفح الكتب التي فتحتها سابقاً أو
            حفظتها للدراسة بدون إنترنت، أو إعادة المحاولة عند عودة الاتصال.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-2xl text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--gold)" }}
          >
            <RefreshCw className="w-4 h-4" />
            <span>إعادة المحاولة</span>
          </button>

          <Link
            href="/"
            className="px-5 py-2.5 rounded-2xl text-sm font-semibold riwaq-pill text-[var(--text-main)]"
          >
            العودة للرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}
