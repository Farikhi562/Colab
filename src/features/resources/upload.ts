"use client";

import * as React from "react";
import { MAX_FILE_BYTES, validateFile } from "@/lib/files";
import type { Resource, ResourceCategory } from "@/lib/types";
import { discardUploadAction, prepareUploadAction, registerFileAction } from "./actions";

/** PUT the file to a signed Storage upload URL, reporting progress. */
function putWithProgress(url: string, file: File, contentType: string, onProgress: (pct: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType || file.type || "application/octet-stream");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? "Ukuran file terlalu besar" : "Unggah gagal")));
    xhr.onerror = () => reject(new Error("Jaringan bermasalah — cek koneksimu"));
    xhr.onabort = () => reject(new DOMException("Unggahan dibatalkan", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export interface UploadTarget {
  projectId: string;
  taskId?: string | null;
  deliverableId?: string | null;
  category?: ResourceCategory;
}

export interface UploadItem {
  id: string;
  name: string;
  size: number;
  progress: number;
  status: "uploading" | "saving" | "done" | "error" | "cancelled";
  error?: string;
  controller: AbortController;
}

/** Upload queue with per-file progress, cancel and server-side registration. */
export function useUploader(target: UploadTarget, onUploaded: (r: Resource) => void) {
  const [items, setItems] = React.useState<UploadItem[]>([]);
  const patch = (id: string, p: Partial<UploadItem>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const uploadOne = React.useCallback(
    async (file: File) => {
      const id = crypto.randomUUID();
      const controller = new AbortController();
      const problem = validateFile(file.name, file.size, file.type);
      setItems((xs) => [...xs, { id, name: file.name, size: file.size, progress: 0, status: problem ? "error" : "uploading", error: problem ?? undefined, controller }]);
      if (problem) return;

      let path: string | null = null;
      try {
        const prep = await prepareUploadAction({ projectId: target.projectId, fileName: file.name, size: file.size, mimeType: file.type });
        if (!prep.ok) throw new Error(prep.error);
        path = prep.data.path;
        await putWithProgress(prep.data.signedUrl, file, prep.data.contentType, (pct) => patch(id, { progress: pct }), controller.signal);
        patch(id, { status: "saving", progress: 100 });
        const reg = await registerFileAction({
          projectId: target.projectId,
          taskId: target.taskId ?? null,
          deliverableId: target.deliverableId ?? null,
          path,
          fileName: file.name,
          title: file.name.replace(/\.[^.]+$/, "").slice(0, 160) || file.name,
          category: target.category ?? "other",
        });
        if (!reg.ok) {
          path = null; // the server already cleaned up
          throw new Error(reg.error);
        }
        patch(id, { status: "done" });
        onUploaded(reg.data);
        setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 1800);
      } catch (e) {
        const cancelled = e instanceof DOMException && e.name === "AbortError";
        patch(id, { status: cancelled ? "cancelled" : "error", error: cancelled ? "Dibatalkan" : (e as Error).message });
        if (path) void discardUploadAction(path);
        if (cancelled) setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 1200);
      }
    },
    [target.projectId, target.taskId, target.deliverableId, target.category, onUploaded],
  );

  const upload = React.useCallback((files: FileList | File[]) => Array.from(files).forEach((f) => void uploadOne(f)), [uploadOne]);
  const dismiss = (id: string) => setItems((xs) => xs.filter((x) => x.id !== id));
  const busy = items.some((i) => i.status === "uploading" || i.status === "saving");

  // Warn before leaving mid-upload.
  React.useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [busy]);

  return { items, upload, dismiss, busy, maxBytes: MAX_FILE_BYTES };
}
