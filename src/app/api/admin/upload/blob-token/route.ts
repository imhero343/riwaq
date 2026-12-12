import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getCurrentAdmin } from "@/lib/auth";
import { ALLOWED_AUDIO_MIME_TYPES } from "@/lib/audio";

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
  return NextResponse.json({
    directBlobEnabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
  });
}

export async function POST(request: NextRequest) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: "Vercel Blob غير مفعّل في هذه البيئة" },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json()) as HandleUploadBody;

    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        // Strictly require authenticated admin session before issuing any upload token
        const admin = await getCurrentAdmin();
        if (!admin) {
          throw new Error("غير مصرح برفع الملفات");
        }
        if (!pathname.startsWith("audio/")) {
          throw new Error("مسار رفع الصوت غير صالح");
        }

        return {
          allowedContentTypes: ALLOWED_AUDIO_MIME_TYPES,
          maximumSizeInBytes: 300 * 1024 * 1024, // 300 MB direct-to-CDN audio support
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // Client saves the returned blob.url directly via /api/admin/books/[id]/audios
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (err) {
    console.error("Blob client upload token error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "فشل تهيئة رفع الملف الصوتي" },
      { status: 400 }
    );
  }
}
