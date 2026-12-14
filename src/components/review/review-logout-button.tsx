"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export function ReviewLogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/admin/login");
        router.refresh();
      }}
      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg riwaq-pill cursor-pointer hover:border-[var(--gold)]"
    >
      <LogOut className="w-3.5 h-3.5" aria-hidden />
      <span>خروج</span>
    </button>
  );
}
