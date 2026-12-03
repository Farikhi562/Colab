import { inflateSync } from "node:zlib";

/**
 * Page count of a PDF without a PDF library: page objects are counted both in
 * the plain file and inside compressed object streams. Returns 0 when unknown.
 */
export function countPdfPages(data: Buffer): number {
  const count = (s: string) => s.match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0;
  const raw = data.toString("latin1");
  let pages = count(raw);
  const stream = /\/Type\s*\/ObjStm[\s\S]{0,300}?stream\r?\n/g;
  while (stream.exec(raw)) {
    const start = stream.lastIndex;
    const end = raw.indexOf("endstream", start);
    if (end < 0) break;
    try {
      pages += count(inflateSync(data.subarray(start, end), { maxOutputLength: 8 * 1024 * 1024 }).toString("latin1"));
    } catch {
      // Encrypted or unusual filter: leave it to the provider.
    }
  }
  return pages;
}

/** The first bytes must match the extension. */
export function looksLike(data: Buffer, mime: string) {
  if (mime === "application/pdf") return data.subarray(0, 5).toString("latin1") === "%PDF-";
  if (mime === "image/png") return data.subarray(1, 4).toString("latin1") === "PNG";
  if (mime === "image/jpeg") return data[0] === 0xff && data[1] === 0xd8;
  if (mime === "image/webp") return data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP";
  return false;
}
