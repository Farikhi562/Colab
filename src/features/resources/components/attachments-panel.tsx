"use client";

import * as React from "react";
import { Link2, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { createClient } from "@/lib/supabase/client";
import { RESOURCE_COLUMNS } from "@/lib/resource-columns";
import type { Member, Resource, ResourceCategory, WorkspaceRole } from "@/lib/types";
import { deleteResourceAction } from "../actions";
import { useUploader } from "../upload";
import { Dropzone, UploadProgressList } from "./dropzone";
import { EditResourceDialog, LinkDialog, PreviewDialog } from "./resource-dialogs";
import { ResourceRow } from "./resource-row";

interface AttachmentsPanelProps {
  projectId: string;
  taskId?: string;
  deliverableId?: string;
  members: Map<string, Member>;
  currentUserId: string;
  role: WorkspaceRole;
  allowLinks?: boolean;
  category?: ResourceCategory;
  onCountChange?: (n: number) => void;
}

/** Files (and optionally links) attached to a task or deliverable. Reuses the resource pipeline. */
export function AttachmentsPanel({ projectId, taskId, deliverableId, members, currentUserId, role, allowLinks, category = "other", onCountChange }: AttachmentsPanelProps) {
  const [items, setItems] = React.useState<Resource[] | null>(null);
  const [error, setError] = React.useState(false);
  const [preview, setPreview] = React.useState<Resource | null>(null);
  const [editing, setEditing] = React.useState<Resource | null>(null);
  const [deleting, setDeleting] = React.useState<Resource | null>(null);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const isAdmin = role === "owner" || role === "admin";

  const load = React.useCallback(async () => {
    let q = createClient().from("project_resources").select(RESOURCE_COLUMNS).eq("project_id", projectId).order("created_at", { ascending: true });
    q = taskId ? q.eq("task_id", taskId) : q.eq("deliverable_id", deliverableId!);
    const { data, error: err } = await q;
    if (err) return setError(true);
    setError(false);
    setItems((data ?? []) as Resource[]);
  }, [projectId, taskId, deliverableId]);

  React.useEffect(() => {
    setItems(null);
    void load();
  }, [load]);
  React.useEffect(() => {
    if (items) onCountChange?.(items.length);
  }, [items, onCountChange]);

  const add = React.useCallback((r: Resource) => setItems((xs) => (xs ? [...xs.filter((x) => x.id !== r.id), r] : [r])), []);
  const uploader = useUploader({ projectId, taskId, deliverableId, category }, add);

  return (
    <section aria-label="Attachments">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[13px] font-bold">
          <Paperclip className="size-4" /> Attachments {items && items.length > 0 && <span className="text-muted-foreground">· {items.length}</span>}
        </h3>
        {allowLinks && (
          <Button variant="ghost" size="sm" onClick={() => setLinkOpen(true)}><Link2 /> Add link</Button>
        )}
      </div>
      {error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load attachments. <button className="font-semibold underline" onClick={load}>Retry</button></p>
      ) : items === null ? (
        <Skeleton className="h-12 rounded-xl" />
      ) : (
        items.length > 0 && (
          <ul className="mb-2 flex flex-col">
            {items.map((r) => (
              <ResourceRow
                key={r.id}
                r={r}
                compact
                uploaderName={r.created_by ? (members.get(r.created_by)?.profile.full_name ?? "Former member") : "Former member"}
                canManage={isAdmin || r.created_by === currentUserId}
                onPreview={setPreview}
                onEdit={setEditing}
                onDelete={setDeleting}
              />
            ))}
          </ul>
        )
      )}
      <div className="flex flex-col gap-2">
        <UploadProgressList items={uploader.items} onDismiss={uploader.dismiss} />
        <Dropzone compact onFiles={uploader.upload} label="Attach files" />
      </div>

      <PreviewDialog resource={preview} onOpenChange={(o) => !o && setPreview(null)} />
      <EditResourceDialog resource={editing} onOpenChange={(o) => !o && setEditing(null)} onSaved={(r) => setItems((xs) => xs?.map((x) => (x.id === r.id ? r : x)) ?? xs)} />
      {allowLinks && (
        <LinkDialog open={linkOpen} onOpenChange={setLinkOpen} projectId={projectId} taskId={taskId} deliverableId={deliverableId} defaultCategory={category} onSaved={add} />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Remove attachment?"
        description={deleting ? `"${deleting.title}" will be permanently deleted.` : undefined}
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const res = await deleteResourceAction(deleting.id);
          if (!res.ok) return void toast.error(res.error);
          setItems((xs) => xs?.filter((x) => x.id !== deleting.id) ?? xs);
          setDeleting(null);
          toast.success("Attachment removed");
        }}
      />
    </section>
  );
}
