export const MAX_CHAT_ATTACHMENT_BYTES = 3 * 1024 * 1024; // 3 MB raw (fits safely under Vercel 4.5 MB limit)

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_FILE_MIMES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

const DANGEROUS_EXTENSIONS = new Set([
  "html",
  "htm",
  "xhtml",
  "svg",
  "svgz",
  "js",
  "mjs",
  "cjs",
  "xml",
  "exe",
  "bat",
  "cmd",
  "ps1",
  "sh",
  "php",
]);

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  zip: "application/zip",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function sanitizeAttachmentFilename(raw: string): string {
  // Strip control characters first (including \r, \n, \0) so directory splitting always works
  const stripped = String(raw || "").replace(/[\x00-\x1f\x7f]+/g, "_");
  const segments = stripped.split(/[/\\]/);
  let base = (segments[segments.length - 1] || "")
    .replace(/[";<>|:*?]/g, "_")
    .replace(/\.\.+/g, ".")
    .trim();
  if (!base || base === "." || base === "..") return "attachment";

  if (base.length > 100) {
    const dotIdx = base.lastIndexOf(".");
    if (dotIdx > 0 && base.length - dotIdx <= 12) {
      const ext = base.slice(dotIdx);
      base = base.slice(0, 100 - ext.length) + ext;
    } else {
      base = base.slice(0, 100);
    }
  }
  return base;
}

export function buildContentDisposition(
  kind: "image" | "file",
  rawName: string,
  forceDownload: boolean
): string {
  const safeName = sanitizeAttachmentFilename(rawName);
  const mode = kind === "image" && !forceDownload ? "inline" : "attachment";
  // ASCII-safe fallback prevents Node Headers ByteString TypeError on Unicode filenames
  const asciiFallback = safeName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_");
  const encoded = encodeURIComponent(safeName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${mode}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function resolveAttachmentMime(
  declaredMime: string,
  filename: string
): { mimeType: string; kind: "image" | "file" } | null {
  const lower = (declaredMime || "").toLowerCase().split(";")[0].trim();
  const hasDot = filename.includes(".");
  const ext = hasDot ? filename.split(".").pop()?.toLowerCase() || "" : "";

  // Block dangerous extensions regardless of caller-declared Content-Type
  if (ext && DANGEROUS_EXTENSIONS.has(ext)) {
    return null;
  }

  // Never allow SVG, HTML, or JS inline uploads (XSS defense)
  if (
    lower === "image/svg+xml" ||
    lower === "text/html" ||
    lower === "application/xhtml+xml" ||
    lower === "text/javascript" ||
    lower === "application/javascript"
  ) {
    return null;
  }

  let resolved = lower;
  if (!resolved || resolved === "application/octet-stream") {
    resolved = ext ? EXT_TO_MIME[ext] || "" : "";
  }

  if (ALLOWED_IMAGE_MIMES.has(resolved)) {
    return { mimeType: resolved, kind: "image" };
  }
  if (ALLOWED_FILE_MIMES.has(resolved)) {
    return { mimeType: resolved, kind: "file" };
  }
  return null;
}

export function verifyImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === "image/gif") {
    const header = buffer.subarray(0, 6).toString("ascii");
    return header === "GIF87a" || header === "GIF89a";
  }
  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return true;
}
