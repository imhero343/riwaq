"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

/** Bottom sheet on phones, centered dialog on wider screens. */
export function Sheet({ children, onClose, label, tall = false }: { children: React.ReactNode; onClose: () => void; label: string; tall?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal aria-label={label}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className={`relative w-full sm:max-w-md bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl pb-[max(1.25rem,env(safe-area-inset-bottom))] ${tall ? "max-h-[85dvh]" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">{label}</h2>
          <button type="button" onClick={onClose} aria-label="close" className="w-9 h-9 rounded-xl flex items-center justify-center riwaq-pill cursor-pointer">
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

