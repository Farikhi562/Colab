import { isOverdue, todayISO } from "./dates";
import type { TaskStatus } from "./types";

export interface TaskLike {
  status: TaskStatus;
  due_date: string | null;
}

export interface ProgressStats {
  total: number;
  todo: number;
  inProgress: number;
  done: number;
  overdue: number;
  /** 0–100, rounded. 0 when there are no tasks. */
  percent: number;
}

/** Project completion = done / total × 100. Handles zero tasks. */
export function computeProgress(tasks: readonly TaskLike[], today = todayISO()): ProgressStats {
  const stats = { total: tasks.length, todo: 0, inProgress: 0, done: 0, overdue: 0, percent: 0 };
  for (const t of tasks) {
    if (t.status === "done") stats.done++;
    else if (t.status === "in_progress") stats.inProgress++;
    else stats.todo++;
    if (isOverdue(t.due_date, t.status, today)) stats.overdue++;
  }
  stats.percent = stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100);
  return stats;
}
