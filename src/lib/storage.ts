import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { put, del } from "@vercel/blob";

export type UploadCategory =
  | "books"
  | "covers"
  | "supplements"
  | "audio"
  | "videos";

export interface StoredFile {
  relativePath: string;
  sizeBytes: number;
  mimeType: string;
  storageProvider: "local" | "vercel-blob";
}

export interface StorageAdapter {
  save(
    category: UploadCategory,
    originalFilename: string,
    mimeType: string,
    buffer: Buffer
  ): Promise<StoredFile>;
  delete(relativePath: string): Promise<void>;
  resolveAbsolutePath(relativePath: string): string;
}

export function getUploadRoot(): string {
  const configured = process.env.UPLOAD_DIR ?? "./data/uploads";
  return path.resolve(process.cwd(), configured);
}

/** e.g. https://files.riwaqhawza.cloud/uploads — set when UPLOAD_DIR is served by the file server. */
function uploadPublicBase(): string | null {
  const raw = process.env.UPLOAD_PUBLIC_BASE?.trim();
  return raw ? raw.replace(/\/+$/, "") : null;
}

export function getPublicUploadsRoot(): string {
  return path.resolve(process.cwd(), "public/uploads");
}

class HybridStorageAdapter implements StorageAdapter {
  resolveAbsolutePath(relativePath: string): string {
    const root = getUploadRoot();
    const cleaned = relativePath.replace(/^\/+/, "");
    const resolved = path.resolve(root, cleaned);
    if (!resolved.startsWith(root + path.sep) && resolved !== root) {
      throw new Error("Invalid file path");
    }
    return resolved;
  }

  async save(
    category: UploadCategory,
    originalFilename: string,
    mimeType: string,
    buffer: Buffer
  ): Promise<StoredFile> {
    const ext =
      path.extname(originalFilename).toLowerCase().replace(/[^.a-z0-9]/g, "") ||
      ".bin";
    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const key = `${category}/${uniqueName}`;

    // 1. Use Vercel Blob automatically whenever BLOB_READ_WRITE_TOKEN is configured
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const blob = await put(key, buffer, {
        access: "public",
        contentType: mimeType,
        addRandomSuffix: false,
      });
      return {
        relativePath: blob.url,
        sizeBytes: buffer.byteLength,
        mimeType,
        storageProvider: "vercel-blob",
      };
    }

    // 2. Friendly error when deployed on Vercel serverless without Blob enabled yet
    if (process.env.VERCEL === "1") {
      throw new Error(
        "لرفع ملفات جديدة على Vercel يرجى تفعيل Vercel Blob المجاني (من تبويب Storage في لوحة Vercel) ليتم تعيين BLOB_READ_WRITE_TOKEN تلقائياً."
      );
    }

    // 3. Default: Local Disk Storage (Local Development & our VPS)
    const root = getUploadRoot();
    const targetDir = path.join(root, category);
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(path.join(targetDir, uniqueName), buffer, { mode: 0o644 });

    // On the VPS the upload folder is also served by the file server (Caddy), so the file gets
    // a direct public address instead of going through /api/files.
    const publicBase = uploadPublicBase();
    return {
      relativePath: publicBase ? `${publicBase}/${key}` : key,
      sizeBytes: buffer.byteLength,
      mimeType,
      storageProvider: "local",
    };
  }

  async delete(relativePath: string): Promise<void> {
    try {
      // A file uploaded on the VPS: remove it from the upload folder.
      const publicBase = uploadPublicBase();
      if (publicBase && relativePath.startsWith(publicBase + "/")) {
        await fs.unlink(this.resolveAbsolutePath(decodeURIComponent(relativePath.slice(publicBase.length + 1))));
        return;
      }
      if (
        relativePath.startsWith("https://") &&
        process.env.BLOB_READ_WRITE_TOKEN
      ) {
        await del(relativePath);
        return;
      }
      if (relativePath.startsWith("/uploads/") || relativePath.startsWith("http")) {
        return; // Bundled static asset or external URL — do not delete from disk
      }
      const abs = this.resolveAbsolutePath(relativePath);
      await fs.unlink(abs);
    } catch {
      // File may already be deleted or external
    }
  }
}

export const storage: StorageAdapter = new HybridStorageAdapter();
export { getFileUrl, getDownloadHref } from "./files";
