"use client";

import * as React from "react";
import { Download, ExternalLink, Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip } from "@/components/ui/tooltip";
import { RESOURCE_CATEGORY } from "@/lib/constants";
import { formatDateTime } from "@/lib/dates";
import { ALLOWED_FILES, canPreview, extensionOf, formatBytes, hostOf } from "@/lib/files";
import type { Resource } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FileIcon } from "./file-icon";
import { downloadResource } from "./resource-dialogs";

interface ResourceRowProps {
  r: Resource;
  uploaderName: string;
  canManage: boolean;
  context?: React.ReactNode;
  compact?: boolean;
  onPreview: (r: Resource) => void;
  onEdit: (r: Resource) => void;
  onDelete: (r: Resource) => void;
}

export function ResourceRow({ r, uploaderName, canManage, context, compact, onPreview, onEdit, onDelete }: ResourceRowProps) {
  const isLink = r.kind === "link";
  const typeLabel = isLink ? hostOf(r.external_url ?? "") : ALLOWED_FILES[extensionOf(r.file_name ?? "")]?.label ?? "File";
  return (
    <li className={cn("group flex items-center gap-3 rounded-xl transition hover:bg-muted/60", compact ? "px-1.5 py-1.5" : "px-3 py-2.5")}>
      <FileIcon name={r.file_name} kind={r.kind} size={compact ? "sm" : "md"} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          {isLink ? (
            <a href={r.external_url!} target="_blank" rel="noopener noreferrer nofollow" className="truncate text-sm font-semibold hover:text-primary hover:underline">
              {r.title}
            </a>
          ) : canPreview(r.file_name) ? (
            <button onClick={() => onPreview(r)} className="truncate text-left text-sm font-semibold hover:text-primary hover:underline">{r.title}</button>
          ) : (
            <button onClick={() => downloadResource(r)} className="truncate text-left text-sm font-semibold hover:text-primary hover:underline">{r.title}</button>
          )}
          {!compact && <Badge className={cn("hidden shrink-0 sm:inline-flex", RESOURCE_CATEGORY[r.category].className)}>{RESOURCE_CATEGORY[r.category].label}</Badge>}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          <span className="font-semibold text-foreground/70">{typeLabel}</span>
          {!isLink && r.size_bytes != null && <> · {formatBytes(r.size_bytes)}</>}
          {" · "}{uploaderName} · {formatDateTime(r.created_at)}
          {context && <> · {context}</>}
        </p>
        {!compact && r.description && <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground/90">{r.description}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {isLink ? (
          <Tooltip content="Buka tautan">
            <Button asChild variant="ghost" size="icon-sm" aria-label={`Buka ${r.title}`}>
              <a href={r.external_url!} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink /></a>
            </Button>
          </Tooltip>
        ) : (
          <>
            {canPreview(r.file_name) && (
              <Tooltip content="Pratinjau">
                <Button variant="ghost" size="icon-sm" className="hidden sm:inline-flex" onClick={() => onPreview(r)} aria-label={`Pratinjau ${r.title}`}><Eye /></Button>
              </Tooltip>
            )}
            <Tooltip content="Unduh">
              <Button variant="ghost" size="icon-sm" onClick={() => downloadResource(r)} aria-label={`Unduh ${r.title}`}><Download /></Button>
            </Tooltip>
          </>
        )}
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Aksi lain untuk ${r.title}`}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onEdit(r)}><Pencil /> Ganti nama / ubah</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => onDelete(r)}><Trash2 /> Hapus</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}
