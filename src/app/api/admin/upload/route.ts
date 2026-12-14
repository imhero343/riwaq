import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { getFileUrl, storage, type UploadCategory } from "@/lib/storage";

const ALLOWED_CATEGORIES = new Set<UploadCategory>([
  "books",
  "covers",
  "supplements",
  "audio",
  "videos",
]);

const MAX_SIZE_BYTES = 500 * 1024 * 1024; // 500MB

export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const categoryRaw = String(formData.get("category") ?? "books") as UploadCategory;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "لم يتم إرسال أي ملف" }, { status: 400 });
    }
    if (!ALLOWED_CATEGORIES.has(categoryRaw)) {
      return NextResponse.json({ error: "تصنيف الملف غير صالح" }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "الملف فارغ" }, { status: 400 });
    }
    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: "حجم الملف يتجاوز الحد المسموح (500 م.ب)" },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await storage.save(
      categoryRaw,
      file.name,
      file.type || "application/octet-stream",
      buffer
    );

    return NextResponse.json({
      ...stored,
      url: getFileUrl(stored.relativePath),
    });
  } catch (err) {
    console.error("Upload error:", err);
    // Only surface our own Arabic messages (e.g. Blob not enabled), not internal errors.
    const message =
      err instanceof Error && /[\u0600-\u06FF]/.test(err.message)
        ? err.message
        : "تعذر حفظ الملف على السيرفر";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
