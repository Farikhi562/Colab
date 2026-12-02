"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { TASK_PRIORITY, TASK_PRIORITY_KEYS, TASK_STATUS, TASK_STATUS_KEYS } from "@/lib/constants";
import type { Member, Task, TaskStatus } from "@/lib/types";
import { taskSchema } from "@/lib/validation";
import { createTaskAction } from "../actions";

interface TaskFormDialogProps {
  workspaceId: string;
  projectId: string;
  members: Member[];
  open: boolean;
  defaultStatus?: TaskStatus;
  defaultAssigneeId?: string | null;
  onOpenChange: (open: boolean) => void;
  onCreated?: (task: Task) => void;
}

export function TaskFormDialog({
  workspaceId, projectId, members, open, defaultStatus = "todo", defaultAssigneeId = null, onOpenChange, onCreated,
}: TaskFormDialogProps) {
  const defaults = React.useMemo(
    () => ({ title: "", description: "", assigneeId: defaultAssigneeId ?? "unassigned", priority: "medium", status: defaultStatus as string, dueDate: "" }),
    [defaultStatus, defaultAssigneeId],
  );
  const form = useForm({ resolver: zodResolver(taskSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;

  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);

  const submit = async (values: ReturnType<typeof taskSchema.parse>, keepOpen: boolean) => {
    const res = await createTaskAction(workspaceId, projectId, values);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    onCreated?.(res.data);
    toast.success("Tugas dibuat");
    if (keepOpen) form.reset({ ...defaults, status: values.status, assigneeId: values.assigneeId ?? "unassigned" });
    else onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={form.handleSubmit((v) => submit(v, false))} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>Tugas baru</DialogTitle>
            <DialogDescription>Pecah pekerjaan jadi sesuatu yang bisa diselesaikan satu orang.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="Judul" htmlFor="t-title" error={errors.title?.message}>
              <Input id="t-title" placeholder="mis. Susun rumusan masalah" autoFocus aria-invalid={!!errors.title} {...form.register("title")} />
            </Field>
            <Field label="Deskripsi" htmlFor="t-desc" optional error={errors.description?.message}>
              <Textarea id="t-desc" rows={3} placeholder="Tambahkan konteks, tautan, atau kriteria selesai" {...form.register("description")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Penanggung jawab" htmlFor="t-assignee">
                <NativeSelect id="t-assignee" {...form.register("assigneeId")}>
                  <option value="unassigned">Belum ada PIC</option>
                  {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.profile.full_name || m.profile.email}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Tanggal tenggat" htmlFor="t-due" optional error={errors.dueDate?.message}>
                <Input id="t-due" type="date" {...form.register("dueDate")} />
              </Field>
              <Field label="Prioritas" htmlFor="t-priority">
                <NativeSelect id="t-priority" {...form.register("priority")}>
                  {[...TASK_PRIORITY_KEYS].reverse().map((p) => <option key={p} value={p}>{TASK_PRIORITY[p].label}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Status" htmlFor="t-status">
                <NativeSelect id="t-status" {...form.register("status")}>
                  {TASK_STATUS_KEYS.map((s) => <option key={s} value={s}>{TASK_STATUS[s].label}</option>)}
                </NativeSelect>
              </Field>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" className="sm:mr-auto" disabled={isSubmitting} onClick={form.handleSubmit((v) => submit(v, true))}>
              Buat & tambah lagi
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Batal</Button>
            <Button type="submit" loading={isSubmitting}>Buat tugas</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
