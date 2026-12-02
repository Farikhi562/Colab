"use client";

import * as React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Lock, MessageSquareText } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import type { Member, Task } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DueChip, PriorityBadge } from "./task-meta";

interface TaskCardProps {
  task: Task;
  assignee?: Member;
  today: string;
  editable: boolean;
  onOpen: (task: Task) => void;
  overlay?: boolean;
  saving?: boolean;
}

export function TaskCardView({ task, assignee, today, editable, onOpen, overlay, saving }: TaskCardProps) {
  return (
    <div
      className={cn(
        "group relative rounded-xl border bg-card p-3 text-left shadow-soft transition-[box-shadow,border-color,transform]",
        "hover:border-[#d9d3f3] hover:shadow-lift",
        overlay && "rotate-[1.5deg] cursor-grabbing border-primary/40 shadow-lift ring-4 ring-primary/10",
        task.status === "done" && "bg-card/80",
        saving && "opacity-70",
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(task)}
        className="absolute inset-0 z-0 rounded-xl"
        aria-label={`Buka tugas ${task.title}`}
      />
      <div className="pointer-events-none relative z-10">
        <div className="mb-2 flex items-center gap-1.5">
          <PriorityBadge priority={task.priority} />
          {!editable && <Lock className="ml-auto size-3.5 text-muted-foreground/60" aria-label="Hanya lihat" />}
        </div>
        <p className={cn("text-sm font-semibold leading-snug", task.status === "done" && "text-muted-foreground line-through decoration-muted-foreground/40")}>
          {task.title}
        </p>
        {task.description && (
          <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted-foreground">{task.description}</p>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          <DueChip date={task.due_date} status={task.status} today={today} className="-ml-1.5" />
          <span className="ml-auto flex items-center gap-2">
            {task.description && <MessageSquareText className="size-3.5 text-muted-foreground/50" aria-hidden />}
            {assignee ? (
              <UserAvatar name={assignee.profile.full_name} src={assignee.profile.avatar_url} seed={assignee.user_id} size="sm" />
            ) : (
              <span className="grid size-7 place-items-center rounded-full border border-dashed border-muted-foreground/30 text-[10px] text-muted-foreground" title="Belum ada PIC">?</span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

export function SortableTaskCard(props: Omit<TaskCardProps, "overlay">) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.task.id,
    data: { type: "task", status: props.task.status },
    disabled: !props.editable,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("touch-manipulation rounded-xl", isDragging && "opacity-40", props.editable && "cursor-grab active:cursor-grabbing")}
      {...(props.editable
        ? { ...attributes, ...listeners, "aria-roledescription": "Tugas yang bisa diseret", "aria-label": `Pindahkan tugas: ${props.task.title}` }
        : { "aria-label": `Tugas: ${props.task.title} (hanya lihat)`, role: "group" })}
    >
      <TaskCardView {...props} />
    </div>
  );
}
