"use client";

import * as React from "react";
import { UploadCloud, X } from "lucide-react";
import { ACCEPT_ATTR, formatBytes } from "@/lib/files";
import { cn } from "@/lib/utils";
import type { UploadItem } from "../upload";

export function Dropzone({
  onFiles, compact, disabled, label = "Seret file ke sini atau klik untuk mengunggah",
}: { onFiles: (files: FileList) => void; compact?: boolean; disabled?: boolean; label?: string }) {
  const input = React.useRef<HTMLInputElement>(null);
  const [over, setOver] = React.useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled && e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
      }}
      className={cn(
        "flex items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#d9d5e8] bg-card/60 text-center transition",
        compact ? "px-3 py-3" : "flex-col px-6 py-8",
        over && "border-primary bg-primary-soft/60",
        disabled && "opacity-60",
      )}
    >
      <span className={cn("grid place-items-center rounded-xl bg-primary-soft text-primary", compact ? "size-8 [&_svg]:size-4" : "size-12 [&_svg]:size-6")}>
        <UploadCloud />
      </span>
      <div className={cn(compact && "text-left")}>
        <button type="button" disabled={disabled} onClick={() => input.current?.click()} className="text-sm font-bold text-primary hover:underline disabled:pointer-events-none">
          {label}
        </button>
        <p className="text-xs text-muted-foreground">PDF, DOCX, XLSX, PPTX, PNG, JPG, ZIP · maks 25 MB per file</p>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT_ATTR}
        className="sr-only"
        aria-label="Pilih file untuk diunggah"
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function UploadProgressList({ items, onDismiss }: { items: UploadItem[]; onDismiss: (id: string) => void }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" aria-label="Unggahan">
      {items.map((u) => (
        <li key={u.id} className="rounded-xl border bg-card px-3 py-2.5 text-sm shadow-soft animate-fade-up">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-semibold">{u.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(u.size)}</span>
            {u.status === "uploading" ? (
              <button onClick={() => u.controller.abort()} className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label={`Batalkan unggahan ${u.name}`}>
                <X className="size-4" />
              </button>
            ) : u.status === "error" ? (
              <button onClick={() => onDismiss(u.id)} className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label="Tutup">
                <X className="size-4" />
              </button>
            ) : null}
          </div>
          {u.status === "error" || u.status === "cancelled" ? (
            <p role="alert" className="mt-1 text-xs font-semibold text-destructive">{u.error}</p>
          ) : (
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-primary-soft" role="progressbar" aria-valuenow={u.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Mengunggah ${u.name}`}>
                <div className={cn("h-full rounded-full transition-[width]", u.status === "done" ? "bg-emerald-500" : "bg-primary")} style={{ width: `${u.progress}%` }} />
              </div>
              <span className="w-16 text-right text-xs font-semibold tabular-nums text-muted-foreground">
                {u.status === "saving" ? "Menyimpan…" : u.status === "done" ? "Selesai ✓" : `${u.progress}%`}
              </span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
