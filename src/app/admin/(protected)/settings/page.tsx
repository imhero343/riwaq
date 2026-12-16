import { getContactInfo } from "@/lib/site-settings";
import { SettingsForm } from "@/components/admin/settings-form";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const contact = await getContactInfo();
  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold">إعدادات الموقع</h1>
        <p className="text-sm text-[var(--text-muted)]">
          وسائل التواصل تظهر في صفحة «من نحن» والفوتر وصفحة تسجيل الدخول. اترك الحقل فارغاً لإخفائه.
        </p>
      </div>
      <SettingsForm initial={contact} />
    </div>
  );
}
