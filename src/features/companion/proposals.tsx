"use client";

import * as React from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { TASK_PRIORITY, TASK_PRIORITY_KEYS } from "@/lib/constants";
import type { TaskPriority } from "@/lib/types";
import { cn } from "@/lib/utils";
import { createApprovedTasksAction } from "@/features/mission-control/actions";
import type { CompanionProposal } from "./shared";

export type Draft = CompanionProposal & { key: string; selected: boolean };
type Option = { id: string; name: string };

/** Editable task drafts. Nothing is written until the user approves. */
export function ProposalList({
  workspaceId, drafts, projects, members, fixedProject, onChange, onCreated,
}: {
  workspaceId: string;
  drafts: Draft[];
  projects: Option[];
  members: Option[];
  fixedProject: boolean;
  onChange: (drafts: Draft[]) => void;
  onCreated: () => void;
}) {
  const [saving, setSaving] = React.useState(false);
  const selected = drafts.filter((d) => d.selected);
  const ready = selected.length > 0 && selected.every((d) => d.title.trim() && d.projectId);
  const update = (key: string, patch: Partial<Draft>) => onChange(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const approve = async () => {
    setSaving(true);
    const done: string[] = [];
    try {
      // Grouped by project so every group is validated against its own project.
      for (const projectId of [...new Set(selected.map((d) => d.projectId as string))]) {
        const res = await createApprovedTasksAction(
          workspaceId,
          projectId,
          selected
            .filter((d) => d.projectId === projectId)
            .map(({ key, title, description, priority, assigneeId, dueDate }) => ({ key, title, description, priority, assigneeId, dueDate })),
        );
        if (!res.ok) {
          toast.error(res.error);
          break;
        }
        done.push(...res.data.created);
        if (res.data.failed) {
          toast.error(res.data.failed);
          break;
        }
      }
    } catch {
      toast.error("Koneksi bermasalah. Cek Papan Tugas dulu sebelum coba lagi.");
    }
    setSaving(false);
    if (done.length) {
      toast.success(`${done.length} tugas masuk ke Kanban 🎉`);
      onChange(drafts.filter((d) => !done.includes(d.key)));
      onCreated();
    }
  };

  if (!drafts.length) return null;
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-primary/30 bg-card p-3">
      <p className="text-xs font-semibold text-muted-foreground">Usulan tugas. Ubah dulu; hanya yang kamu setujui yang dibuat.</p>
      {drafts.map((d) => (
        <div key={d.key} className={cn("rounded-xl border p-3", !d.selected && "opacity-60")}>
          <div className="flex items-center gap-2">
            <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={d.selected} disabled={saving} aria-label={`Pilih ${d.title}`} onChange={(e) => update(d.key, { selected: e.target.checked })} />
            <Input aria-label="Judul tugas" value={d.title} maxLength={200} disabled={saving} onChange={(e) => update(d.key, { title: e.target.value })} />
            <Button type="button" variant="ghost" size="icon-sm" disabled={saving} aria-label="Tolak usulan" onClick={() => onChange(drafts.filter((x) => x.key !== d.key))}>
              <X />
            </Button>
          </div>
          <Textarea aria-label="Deskripsi tugas" className="mt-2 min-h-[56px]" value={d.description} maxLength={1000} disabled={saving} onChange={(e) => update(d.key, { description: e.target.value })} />
          <div className={cn("mt-2 grid gap-2", fixedProject ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
            {!fixedProject && (
              <NativeSelect aria-label="Proyek" value={d.projectId ?? ""} disabled={saving} onChange={(e) => update(d.key, { projectId: e.target.value || null })}>
                <option value="">Pilih proyek…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </NativeSelect>
            )}
            <NativeSelect aria-label="PIC" value={d.assigneeId ?? ""} disabled={saving} onChange={(e) => update(d.key, { assigneeId: e.target.value || null })}>
              <option value="">Belum ada PIC</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </NativeSelect>
            <Input aria-label="Tenggat" type="date" value={d.dueDate ?? ""} disabled={saving} onChange={(e) => update(d.key, { dueDate: e.target.value || null })} />
            <NativeSelect aria-label="Prioritas" value={d.priority} disabled={saving} onChange={(e) => update(d.key, { priority: e.target.value as TaskPriority })}>
              {TASK_PRIORITY_KEYS.map((k) => <option key={k} value={k}>Prioritas {TASK_PRIORITY[k].label}</option>)}
            </NativeSelect>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {selected.some((d) => !d.projectId) && <span className="mr-auto text-xs text-amber-600">Pilih proyek untuk tiap tugas yang dicentang.</span>}
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => onChange([])}>Tolak semua</Button>
        <Button type="button" size="sm" loading={saving} disabled={!ready} onClick={approve}>Setujui & buat {selected.length} tugas</Button>
      </div>
    </div>
  );
}
