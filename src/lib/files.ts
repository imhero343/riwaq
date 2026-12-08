export function getFileUrl(relativePath: string | null | undefined): string | null {
  if (!relativePath) return null;
  if (
    relativePath.startsWith("http://") ||
    relativePath.startsWith("https://") ||
    relativePath.startsWith("/uploads/")
  ) {
    return relativePath;
  }
  return `/api/files/${relativePath.replace(/^\/+/, "")}`;
}

export function getDownloadHref(
  fileUrl: string,
  suggestedName?: string
): string {
  if (fileUrl.startsWith("/api/files/")) {
    const nameParam = suggestedName
      ? `&name=${encodeURIComponent(suggestedName)}`
      : "";
    return `${fileUrl}?download=1${nameParam}`;
  }
  return fileUrl;
}
