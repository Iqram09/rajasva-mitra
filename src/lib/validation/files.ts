/**
 * Upload validation. The declared MIME type from the browser is not trusted:
 * files are identified by their magic bytes and must match an allow-list.
 */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB per file

export const ALLOWED_MIME = ["application/pdf", "image/png", "image/jpeg"] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];

export function sniffMime(bytes: Uint8Array): AllowedMime | null {
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return "application/pdf"; // %PDF-
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  return null;
}

export function extensionFor(mime: AllowedMime): string {
  return mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : "jpg";
}

/** Keeps a display-safe file name: strips paths and control characters, limits length. */
export function sanitiseFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "document";
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_").trim();
  return (cleaned || "document").slice(0, 120);
}

export type FileCheck = { ok: true; mime: AllowedMime } | { ok: false; error: "FILE_TOO_LARGE" | "FILE_TYPE" };

export function validateUpload(bytes: Uint8Array): FileCheck {
  if (bytes.byteLength === 0) return { ok: false, error: "FILE_TYPE" };
  if (bytes.byteLength > MAX_UPLOAD_BYTES) return { ok: false, error: "FILE_TOO_LARGE" };
  const mime = sniffMime(bytes);
  if (!mime) return { ok: false, error: "FILE_TYPE" };
  return { ok: true, mime };
}
