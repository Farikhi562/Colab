import { CalendarDays, Flag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/constants";
import { daysUntil, dueLabel, todayISO } from "@/lib/dates";
import type { TaskPriority, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PriorityBadge({ priority, className }: { priority: TaskPriority; className?: string }) {
  const p = TASK_PRIORITY[priority];
  return (
    <Badge className={cn(p.className, "gap-1", className)}>
      <Flag className="size-3" strokeWidth={2.5} />
      {p.label}
    </Badge>
  );
}

export function StatusPill({ status }: { status: TaskStatus }) {
  const s = TASK_STATUS[status];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground/75">
      <span className={cn("size-2 rounded-full", s.dot)} />
      {s.label}
    </span>
  );
}

export function DueChip({ date, status, today = todayISO(), className }: { date: string | null; status: TaskStatus; today?: string; className?: string }) {
  if (!date) return null;
  const d = daysUntil(date, today);
  const done = status === "done";
  const tone = done
    ? "text-muted-foreground"
    : d < 0
      ? "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200"
      : d <= 1
        ? "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200"
        : "text-muted-foreground";
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-semibold", tone, className)}>
      <CalendarDays className="size-3.5" />
      {dueLabel(date, today)}
    </span>
  );
}
