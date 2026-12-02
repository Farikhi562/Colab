"use client";

import * as React from "react";
import Link from "next/link";
import { Link2, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { RESOURCE_CATEGORY, RESOURCE_CATEGORY_KEYS } from "@/lib/constants";
import type { Member, Resource, ResourceCategory, WorkspaceRole } from "@/lib/types";
import { deleteResourceAction } from "../actions";
import { useUploader } from "../upload";
import { Dropzone, UploadProgressList } from "./dropzone";
import { EditResourceDialog, LinkDialog, PreviewDialog } from "./resource-dialogs";
import { ResourceRow } from "./resource-row";

type Scope = "all" | "library" | "tasks" | "deliverables";
type Sort = "newest" | "oldest" | "name";

interface ResourceHubProps {
  workspaceId: string;
  projectId: string;
  initial: Resource[];
  members: Member[];
  taskTitles: Record<string, string>;
  deliverableTitles: Record<string, string>;
  currentUserId: string;
  role: WorkspaceRole;
}

export function ResourceHub({ workspaceId, projectId, initial, members, taskTitles, deliverableTitles, currentUserId, role }: ResourceHubProps) {
  const [items, setItems] = React.useState(initial);
  React.useEffect(() => setItems(initial), [initial]);
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<"all" | ResourceCategory>("all");
  const [scope, setScope] = React.useState<Scope>("all");
  const [sort, setSort] = React.useState<Sort>("newest");
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [uploadCategory, setUploadCategory] = React.useState<ResourceCategory>("documents");
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<Resource | null>(null);
  const [editing, setEditing] = React.useState<Resource | null>(null);
  const [deleting, setDeleting] = React.useState<Resource | null>(null);
  const memberById = React.useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const isAdmin = role === "owner" || role === "admin";

  const add = React.useCallback((r: Resource) => setItems((xs) => [r, ...xs.filter((x) => x.id !== r.id)]), []);
  const uploader = useUploader({ projectId, category: uploadCategory }, add);

  const q = query.trim().toLowerCase();
  const visible = items
    .filter((r) => category === "all" || r.category === category)
    .filter((r) =>
      scope === "all" ? true : scope === "library" ? !r.task_id && !r.deliverable_id : scope === "tasks" ? Boolean(r.task_id) : Boolean(r.deliverable_id),
    )
    .filter((r) => !q || [r.title, r.file_name, r.external_url, r.description].some((v) => v?.toLowerCase().includes(q)))
    .sort((a, b) => (sort === "name" ? a.title.localeCompare(b.title) : sort === "oldest" ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at)));

  const counts = {
    all: items.length,
    library: items.filter((r) => !r.task_id && !r.deliverable_id).length,
    tasks: items.filter((r) => r.task_id).length,
    deliverables: items.filter((r) => r.deliverable_id).length,
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented
          ariaLabel="Resource source"
          value={scope}
          onChange={setScope}
          options={[
            { value: "all", label: "All", count: counts.all },
            { value: "library", label: "Library", count: counts.library },
            { value: "tasks", label: "Task files", count: counts.tasks },
            { value: "deliverables", label: "Deliverables", count: counts.deliverables },
          ]}
        />
        <div className="flex gap-2 lg:ml-auto">
          <Button variant="outline" onClick={() => setLinkOpen(true)}><Link2 /> Add link</Button>
          <Button onClick={() => setUploadOpen(true)}><Upload /> Upload files</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search resources…" className="h-9 pl-9" aria-label="Search resources" />
        </div>
        <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="h-9 w-auto" aria-label="Filter by category">
          <option value="all">All categories</option>
          {RESOURCE_CATEGORY_KEYS.map((c) => <option key={c} value={c}>{RESOURCE_CATEGORY[c].label}</option>)}
        </NativeSelect>
        <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 w-auto" aria-label="Sort resources">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name A–Z</option>
        </NativeSelect>
      </div>

      <UploadProgressList items={uploader.items} onDismiss={uploader.dismiss} />

      {items.length === 0 ? (
        <EmptyState
          emoji="🗂️"
          title="Belum ada resource"
          description="Upload the guidebook, research papers, drafts and designs, or save links to Figma, Docs and repos, so the whole team finds them in one place."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setUploadOpen(true)}><Upload /> Upload files</Button>
              <Button variant="outline" onClick={() => setLinkOpen(true)}><Link2 /> Add link</Button>
            </div>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState compact emoji="🔍" title="Nothing matches" description="Try another search, category or source." />
      ) : (
        <ul className="flex flex-col rounded-2xl border bg-card p-1.5 shadow-soft" aria-label="Resources">
          {visible.map((r) => (
            <ResourceRow
              key={r.id}
              r={r}
              uploaderName={r.created_by ? (memberById.get(r.created_by)?.profile.full_name ?? "Former member") : "Former member"}
              canManage={isAdmin || r.created_by === currentUserId}
              context={
                r.task_id ? (
                  <Link className="font-semibold text-primary hover:underline" href={`/w/${workspaceId}/projects/${projectId}/board?task=${r.task_id}`}>
                    Task: {taskTitles[r.task_id] ?? "task"}
                  </Link>
                ) : r.deliverable_id ? (
                  <Link className="font-semibold text-primary hover:underline" href={`/w/${workspaceId}/projects/${projectId}/deliverables?d=${r.deliverable_id}`}>
                    Deliverable: {deliverableTitles[r.deliverable_id] ?? "deliverable"}
                  </Link>
                ) : null
              }
              onPreview={setPreview}
              onEdit={setEditing}
              onDelete={setDeleting}
            />
          ))}
        </ul>
      )}

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Upload files</DialogTitle>
            <DialogDescription>Files are stored privately; only members of this workspace can open them.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4 pb-6">
            <Field label="Category" htmlFor="up-cat">
              <NativeSelect id="up-cat" value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value as ResourceCategory)}>
                {RESOURCE_CATEGORY_KEYS.map((c) => <option key={c} value={c}>{RESOURCE_CATEGORY[c].label}</option>)}
              </NativeSelect>
            </Field>
            <Dropzone onFiles={(f) => uploader.upload(f)} />
            <UploadProgressList items={uploader.items} onDismiss={uploader.dismiss} />
          </DialogBody>
        </DialogContent>
      </Dialog>

      <LinkDialog open={linkOpen} onOpenChange={setLinkOpen} projectId={projectId} defaultCategory="research" onSaved={add} />
      <PreviewDialog resource={preview} onOpenChange={(o) => !o && setPreview(null)} />
      <EditResourceDialog resource={editing} onOpenChange={(o) => !o && setEditing(null)} onSaved={(r) => setItems((xs) => xs.map((x) => (x.id === r.id ? r : x)))} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete resource?"
        description={deleting ? `"${deleting.title}" will be permanently deleted${deleting.kind === "file" ? " for everyone, including the stored file" : ""}.` : undefined}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const res = await deleteResourceAction(deleting.id);
          if (!res.ok) return void toast.error(res.error);
          setItems((xs) => xs.filter((x) => x.id !== deleting.id));
          setDeleting(null);
          toast.success("Deleted");
        }}
      />
    </div>
  );
}
