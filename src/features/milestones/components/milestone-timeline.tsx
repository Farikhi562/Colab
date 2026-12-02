"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Check, Flag, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { MILESTONE_STATUS, MILESTONE_STATUS_KEYS, MILESTONE_SUGGESTIONS } from "@/lib/constants";
import { daysUntil, formatDate } from "@/lib/dates";
import type { Milestone, MilestoneStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { milestoneSchema } from "@/lib/validation";
import {
  createMilestoneAction, deleteMilestoneAction, reorderMilestonesAction, setMilestoneStatusAction, updateMilestoneAction,
} from "../actions";

interface Props {
  workspaceId: string;
  projectId: string;
  milestones: Milestone[];
  canManage: boolean;
  today: string;
}

export function MilestoneTimeline({ workspaceId, projectId, milestones: initial, canManage, today }: Props) {
  const [items, setItems] = React.useState(initial);
  const [editing, setEditing] = React.useState<Milestone | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<Milestone | null>(null);
  React.useEffect(() => setItems(initial), [initial]);

  const completed = items.filter((m) => m.status === "completed").length;

  async function toggle(m: Milestone) {
    const next: MilestoneStatus = m.status === "completed" ? "pending" : "completed";
    setItems((xs) => xs.map((x) => (x.id === m.id ? { ...x, status: next } : x)));
    const res = await setMilestoneStatusAction(workspaceId, projectId, m.id, next);
    if (!res.ok) {
      toast.error(res.error);
      setItems((xs) => xs.map((x) => (x.id === m.id ? m : x)));
    } else if (next === "completed") toast.success(`Milestone tercapai: ${m.title} 🎉`);
  }

  async function move(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const prev = items;
    const next = [...items];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setItems(next);
    const res = await reorderMilestonesAction(workspaceId, projectId, next.map((m) => m.id));
    if (!res.ok) {
      toast.error(res.error);
      setItems(prev);
    }
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="font-bold text-foreground">{completed}</span> of {items.length} milestones reached
        </p>
        {canManage && (
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add milestone
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          emoji="🗺️"
          title="Belum ada milestone"
          description={canManage ? "Map out the big checkpoints: registration, proposal, prototype, final submission." : "Your admins haven't added milestones yet."}
          action={canManage && <Button onClick={() => setEditing("new")}><Plus /> Add first milestone</Button>}
        />
      ) : (
        <ol className="relative">
          {items.map((m, i) => {
            const done = m.status === "completed";
            const overdue = !done && m.due_date !== null && daysUntil(m.due_date, today) < 0;
            const isLast = i === items.length - 1;
            return (
              <li key={m.id} className="relative flex gap-4 pb-4 animate-fade-up" style={{ animationDelay: `${i * 30}ms` }}>
                {!isLast && <span className={cn("absolute left-[17px] top-10 bottom-0 w-0.5 rounded-full", done ? "bg-emerald-200" : "bg-border")} aria-hidden />}
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => toggle(m)}
                  className={cn(
                    "relative z-10 mt-1 grid size-9 shrink-0 place-items-center rounded-full border-2 transition",
                    done ? "border-emerald-500 bg-emerald-500 text-white" : m.status === "in_progress" ? "border-primary bg-primary-soft text-primary" : "border-[#d9d5e8] bg-card text-muted-foreground",
                    canManage && !done && "hover:border-emerald-400 hover:text-emerald-500",
                  )}
                  aria-label={done ? `Mark ${m.title} as not completed` : `Mark ${m.title} as completed`}
                  aria-pressed={done}
                >
                  {done ? <Check className="size-4" strokeWidth={3} /> : <Flag className="size-4" />}
                </button>
                <div className="min-w-0 flex-1 rounded-2xl border bg-card p-4 shadow-soft">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className={cn("font-bold leading-snug", done && "text-muted-foreground line-through decoration-muted-foreground/40")}>{m.title}</h3>
                      {m.description && <p className="mt-1 text-sm text-muted-foreground">{m.description}</p>}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <Badge className={MILESTONE_STATUS[m.status].className}>{MILESTONE_STATUS[m.status].label}</Badge>
                        {m.due_date && (
                          <span className={cn("text-xs font-semibold", overdue ? "text-rose-600" : "text-muted-foreground")}>
                            {overdue ? "Overdue · " : "Due "}{formatDate(m.due_date, "EEE, d MMM yyyy")}
                          </span>
                        )}
                      </div>
                    </div>
                    {canManage && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.title}`}><MoreHorizontal /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditing(m)}><Pencil /> Edit</DropdownMenuItem>
                          <DropdownMenuItem disabled={i === 0} onSelect={() => move(i, -1)}><ArrowUp /> Move up</DropdownMenuItem>
                          <DropdownMenuItem disabled={isLast} onSelect={() => move(i, 1)}><ArrowDown /> Move down</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem destructive onSelect={() => setDeleting(m)}><Trash2 /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <MilestoneDialog
        workspaceId={workspaceId}
        projectId={projectId}
        milestone={editing === "new" ? undefined : (editing ?? undefined)}
        open={editing !== null}
        existingTitles={items.map((m) => m.title)}
        onOpenChange={(o) => !o && setEditing(null)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete milestone?"
        description={deleting ? `"${deleting.title}" will be removed from the timeline.` : undefined}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const res = await deleteMilestoneAction(workspaceId, projectId, deleting.id);
          if (!res.ok) return void toast.error(res.error);
          setItems((xs) => xs.filter((x) => x.id !== deleting.id));
          toast.success("Milestone deleted");
          setDeleting(null);
        }}
      />
    </div>
  );
}

function MilestoneDialog({
  workspaceId, projectId, milestone, open, onOpenChange, existingTitles,
}: { workspaceId: string; projectId: string; milestone?: Milestone; open: boolean; onOpenChange: (o: boolean) => void; existingTitles: string[] }) {
  const defaults = React.useMemo(
    () => ({ title: milestone?.title ?? "", description: milestone?.description ?? "", dueDate: milestone?.due_date ?? "", status: (milestone?.status ?? "pending") as string }),
    [milestone],
  );
  const form = useForm({ resolver: zodResolver(milestoneSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  const suggestions = MILESTONE_SUGGESTIONS.filter((s) => !existingTitles.includes(s)).slice(0, 4);

  const onSubmit = form.handleSubmit(async (values) => {
    const res = milestone
      ? await updateMilestoneAction(workspaceId, projectId, milestone.id, values)
      : await createMilestoneAction(workspaceId, projectId, values);
    if (!res.ok) return void toast.error(res.error);
    toast.success(res.message ?? "Saved");
    onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent>
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{milestone ? "Edit milestone" : "New milestone"}</DialogTitle>
            <DialogDescription>Milestones are the big checkpoints of your competition journey.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="Title" htmlFor="m-title" error={errors.title?.message}>
              <Input id="m-title" autoFocus placeholder="Proposal finalized" aria-invalid={!!errors.title} {...form.register("title")} />
            </Field>
            {!milestone && suggestions.length > 0 && (
              <div className="-mt-2 flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button key={s} type="button" onClick={() => form.setValue("title", s, { shouldValidate: true })} className="rounded-full border bg-card px-2.5 py-1 text-xs font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-primary">
                    + {s}
                  </button>
                ))}
              </div>
            )}
            <Field label="Description" htmlFor="m-desc" optional error={errors.description?.message}>
              <Textarea id="m-desc" rows={2} {...form.register("description")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Due date" htmlFor="m-due" optional error={errors.dueDate?.message}>
                <Input id="m-due" type="date" {...form.register("dueDate")} />
              </Field>
              <Field label="Status" htmlFor="m-status">
                <NativeSelect id="m-status" {...form.register("status")}>
                  {MILESTONE_STATUS_KEYS.map((s) => <option key={s} value={s}>{MILESTONE_STATUS[s].label}</option>)}
                </NativeSelect>
              </Field>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>{milestone ? "Save" : "Add milestone"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
