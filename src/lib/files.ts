// File rules shared by the browser (instant feedback) and the server
// (authoritative). The database re-checks size/type from Storage metadata.
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const STORAGE_BUCKET = "project-files";

export const ALLOWED_FILES: Record<string, { mime: string[]; kind: FileKind; label: string }> = {
  pdf: { mime: ["application/pdf"], kind: "pdf", label: "PDF" },
  docx: { mime: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"], kind: "doc", label: "Word" },
  xlsx: { mime: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], kind: "sheet", label: "Excel" },
  pptx: { mime: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"], kind: "slides", label: "PowerPoint" },
  png: { mime: ["image/png"], kind: "image", label: "PNG" },
  webp: { mime: ["image/webp"], kind: "image", label: "WEBP" },
  jpg: { mime: ["image/jpeg"], kind: "image", label: "JPG" },
  jpeg: { mime: ["image/jpeg"], kind: "image", label: "JPG" },
  zip: { mime: ["application/zip", "application/x-zip-compressed"], kind: "zip", label: "ZIP" },
};
export type FileKind = "pdf" | "doc" | "sheet" | "slides" | "image" | "zip" | "link";

export const ACCEPT_ATTR = Object.keys(ALLOWED_FILES).map((e) => `.${e}`).join(",");

export function extensionOf(name: string) {
  return (name.match(/\.([A-Za-z0-9]+)$/)?.[1] ?? "").toLowerCase();
}

/** Canonical MIME for a file name (browsers sometimes report "" or odd types). */
export function mimeFor(name: string) {
  return ALLOWED_FILES[extensionOf(name)]?.mime[0] ?? "";
}

export function validateFile(name: string, size: number, type?: string): string | null {
  const rule = ALLOWED_FILES[extensionOf(name)];
  if (!rule) return "Hanya file PDF, DOCX, XLSX, PPTX, PNG, JPG, WEBP, dan ZIP yang diizinkan.";
  if (type && type !== "" && type !== "application/octet-stream" && !rule.mime.includes(type)) {
    return "Jenis file tidak sesuai dengan ekstensinya.";
  }
  if (size <= 0) return "File ini kosong.";
  if (size > MAX_FILE_BYTES) return "Ukuran file maksimal 25 MB.";
  return null;
}

export function fileKind(name: string | null | undefined, kind?: "file" | "link"): FileKind {
  if (kind === "link") return "link";
  return ALLOWED_FILES[extensionOf(name ?? "")]?.kind ?? "doc";
}

export function canPreview(name: string | null | undefined) {
  const k = fileKind(name);
  return k === "pdf" || k === "image";
}

/** Safe object-name segment: keeps letters, digits, dot, dash, underscore. */
export function safeFileName(name: string) {
  const ext = extensionOf(name);
  const base = name.replace(/\.[^.]+$/, "").normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").slice(0, 80) || "file";
  return `${base}.${ext}`;
}

export function formatBytes(n: number | null | undefined) {
  if (n == null) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
