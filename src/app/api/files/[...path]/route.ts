import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { NextRequest, NextResponse } from "next/server";
import { getPublicUploadsRoot, storage } from "@/lib/storage";

const MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".m4v": "video/x-m4v",
  ".mov": "video/quicktime",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/opus",
  ".wav": "audio/wav",
  ".webm": "video/webm",
  ".flac": "audio/flac",
  ".amr": "audio/amr",
  ".3gp": "audio/3gpp",
};

async function findExistingFile(relativePath: string): Promise<string | null> {
  const primary = storage.resolveAbsolutePath(relativePath);
  try {
    const stat = await fsp.stat(primary);
    if (stat.isFile()) return primary;
  } catch {
    // Fallback to bundled public/uploads for serverless deployments
  }

  const pubRoot = getPublicUploadsRoot();
  const cleaned = relativePath.replace(/^\/+/, "");
  const fallback = path.resolve(pubRoot, cleaned);
  if (fallback.startsWith(pubRoot + path.sep)) {
    try {
      const stat = await fsp.stat(fallback);
      if (stat.isFile()) return fallback;
    } catch {
      return null;
    }
  }
  return null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    if (!segments || segments.length === 0) {
      return NextResponse.json({ error: "Missing file path" }, { status: 400 });
    }

    const relativePath = segments.join("/");
    const absPath = await findExistingFile(relativePath);
    if (!absPath) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const stat = await fsp.stat(absPath);
    const ext = path.extname(absPath).toLowerCase();
    const contentType = MIME_MAP[ext] ?? "application/octet-stream";
    const fileSize = stat.size;
    const isDownload = request.nextUrl.searchParams.get("download") === "1";
    const downloadName =
      request.nextUrl.searchParams.get("name") || path.basename(absPath);
    const encodedName = encodeURIComponent(downloadName);

    const baseHeaders: Record<string, string> = {
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": isDownload
        ? `attachment; filename*=UTF-8''${encodedName}`
        : `inline; filename*=UTF-8''${encodedName}`,
    };
    if (ext === ".svg") {
      // Uploaded SVGs can carry <script>. Still render fine inside <img>,
      // but never execute when opened directly on our origin.
      baseHeaders["Content-Security-Policy"] =
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox; frame-ancestors 'self'";
    } else {
      baseHeaders["Content-Security-Policy"] = "frame-ancestors 'self'";
    }

    const rangeHeader = request.headers.get("range");
    if (rangeHeader) {
      const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;
        if (start >= fileSize || end >= fileSize || start > end) {
          return new NextResponse(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${fileSize}` },
          });
        }
        const chunkSize = end - start + 1;
        const nodeStream = fs.createReadStream(absPath, { start, end });
        const webStream = Readable.toWeb(nodeStream) as ReadableStream;
        return new NextResponse(webStream, {
          status: 206,
          headers: {
            ...baseHeaders,
            "Content-Range": `bytes ${start}-${end}/${fileSize}`,
            "Content-Length": String(chunkSize),
          },
        });
      }
    }

    const nodeStream = fs.createReadStream(absPath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;
    return new NextResponse(webStream, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Length": String(fileSize),
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
