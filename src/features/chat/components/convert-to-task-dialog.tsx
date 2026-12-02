"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MessageSquareQuote } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { TASK_PRIORITY, TASK_PRIORITY_KEYS, TASK_STATUS, TASK_STATUS_KEYS } from "@/lib/constants";
import type { Channel, ChatMessage, Member, Task } from "@/lib/types";
import { messageToTaskSchema } from "@/lib/validation";
import { createTaskFromMessageAction } from "../actions";

export interface ProjectOption {
  id: string;
  name: string;
  icon: string;
  status: string;
}

function titleFrom(body: string) {
  const first = body.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  return first.length > 120 ? `${first.slice(0, 117).trimEnd()}…` : first;
}

interface Props {
  workspaceId: string;
  channel: Channel;
  message: ChatMessage | null;
  senderName: string;
  members: Member[];
  projects: ProjectOption[];
  onOpenChange: (open: boolean) => void;
  onCreated: (task: Task) => void;
}

export function ConvertToTaskDialog({ workspaceId, channel, message, senderName, members, projects, onOpenChange, onCreated }: Props) {
  const open = message !== null;
  const lockedProject = channel.project_id;
  const choices = projects.filter((p) => p.status !== "archived");
  const defaults = React.useMemo(
    () => ({
      messageId: message?.id ?? "",
      projectId: lockedProject ?? "",
      title: message ? titleFrom(message.body) : "",
      description: message ? `${message.body}\n\n— From #${channel.name}, ${senderName}` : "",
      assigneeId: "unassigned",
      priority: "medium",
      status: "todo",
      dueDate: "",
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [message?.id],
  );
  const form = useForm({ resolver: zodResolver(messageToTaskSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await createTaskFromMessageAction(workspaceId, values);
    if (!res.ok) return void toast.error(res.error);
    onCreated(res.data);
    toast.success(res.message ?? "Task created", {
      action: { label: "Open task", onClick: () => (window.location.href = `/w/${workspaceId}/projects/${res.data.project_id}/board?task=${res.data.id}`) },
    });
    onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>Create task from message</DialogTitle>
            <DialogDescription>Review the details. Nothing is created until you confirm.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {message && (
              <div className="flex gap-2.5 rounded-xl border-l-4 border-primary/40 bg-primary-soft/50 px-3 py-2.5 text-sm">
                <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-primary">{senderName} · #{channel.name}</p>
                  <p className="line-clamp-3 whitespace-pre-wrap text-foreground/80">{message.body}</p>
                </div>
              </div>
            )}
            <Field
              label="Project"
              htmlFor="mt-project"
              error={errors.projectId?.message}
              hint={lockedProject ? "This is a project channel, so the task goes to its project." : "Messages from workspace channels need a destination project."}
            >
              <NativeSelect id="mt-project" disabled={Boolean(lockedProject)} aria-invalid={!!errors.projectId} {...form.register("projectId")}>
                {!lockedProject && <option value="">Choose a project…</option>}
                {(lockedProject ? projects.filter((p) => p.id === lockedProject) : choices).map((p) => (
                  <option key={p.id} value={p.id}>{p.icon} {p.name}</option>
                ))}
              </NativeSelect>
            </Field>
            {lockedProject && <input type="hidden" {...form.register("projectId")} />}
            <Field label="Task title" htmlFor="mt-title" error={errors.title?.message}>
              <Input id="mt-title" autoFocus aria-invalid={!!errors.title} {...form.register("title")} />
            </Field>
            <Field label="Description" htmlFor="mt-desc" optional error={errors.description?.message}>
              <Textarea id="mt-desc" rows={4} {...form.register("description")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Assignee" htmlFor="mt-assignee">
                <NativeSelect id="mt-assignee" {...form.register("assigneeId")}>
                  <option value="unassigned">Unassigned</option>
                  {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.profile.full_name || m.profile.email}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Deadline" htmlFor="mt-due" optional error={errors.dueDate?.message}>
                <Input id="mt-due" type="date" {...form.register("dueDate")} />
              </Field>
              <Field label="Priority" htmlFor="mt-priority">
                <NativeSelect id="mt-priority" {...form.register("priority")}>
                  {[...TASK_PRIORITY_KEYS].reverse().map((p) => <option key={p} value={p}>{TASK_PRIORITY[p].label}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Status" htmlFor="mt-status">
                <NativeSelect id="mt-status" {...form.register("status")}>
                  {TASK_STATUS_KEYS.map((s) => <option key={s} value={s}>{TASK_STATUS[s].label}</option>)}
                </NativeSelect>
              </Field>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" loading={isSubmitting} disabled={!lockedProject && choices.length === 0}>Create task</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
