"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function NoteStatusButton({ id, status }: { id: number; status: "open" | "resolved" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    try {
      const res = await fetch(`/api/review/notes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: status === "open" ? "resolved" : "open" }),
      });
      if (res.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={toggle}
      className="px-3 py-1.5 rounded-lg text-xs riwaq-pill cursor-pointer disabled:opacity-50"
    >
      {status === "open" ? "عولجت" : "إعادة فتح"}
    </button>
  );
}
