import Link from "next/link";
import { RiwaqLogo } from "@/components/riwaq-logo";

export default function NotFound() {
  return (
    <div className="max-w-lg mx-auto px-4 py-20 text-center">
      <div className="riwaq-card p-8 space-y-5 flex flex-col items-center">
        <RiwaqLogo size="lg" showText={false} />
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[var(--text-main)]">
            الصفحة غير موجودة
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            يبدو أن الرابط الذي تبحث عنه غير متوفر أو تم نقله.
          </p>
        </div>
        <Link
          href="/"
          className="px-6 py-2.5 rounded-2xl text-sm font-semibold text-white"
          style={{ backgroundColor: "var(--gold)" }}
        >
          العودة إلى الرئيسية
        </Link>
      </div>
    </div>
  );
}
