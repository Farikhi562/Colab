import { TASK_PRIORITY } from "./constants";
import type { Task } from "./types";

export type TaskSort = "deadline" | "priority" | "recent";

export function sortTasks<T extends Pick<Task, "due_date" | "priority" | "updated_at">>(tasks: T[], sort: TaskSort): T[] {
  const byDue = (a: T, b: T) => (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31");
  const byPriority = (a: T, b: T) => TASK_PRIORITY[b.priority].weight - TASK_PRIORITY[a.priority].weight;
  return [...tasks].sort((a, b) => {
    if (sort === "priority") return byPriority(a, b) || byDue(a, b);
    if (sort === "recent") return b.updated_at.localeCompare(a.updated_at);
    return byDue(a, b) || byPriority(a, b);
  });
}
