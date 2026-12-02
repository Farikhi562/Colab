"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, Search } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-picker";
import { Input, NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { daysUntil } from "@/lib/dates";
import { sortTasks, type TaskSort } from "@/lib/task-sort";
import type { ColorKey, Member, Task, TaskStatus, WorkspaceRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { updateTaskAction } from "../actions";
import { TaskDetailSheet } from "./task-detail-sheet";
import { DueChip, PriorityBadge, StatusPill } from "./task-meta";

type MiniProject = { id: string; name: string; icon: string; color: ColorKey };

interface Props {
  workspaceId: string;
  tasks: Task[];
  projects: MiniProject[];
  members: Member[];
  currentUserId: string;
  role: WorkspaceRole;
  today: string;
  initialOpenTaskId: string | null;
}

export function MyTasksView({ workspaceId, tasks: initial, projects, members, currentUserId, role, today, initialOpenTaskId }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [tasks, setTasks] = React.useState(initial);
  const [filter, setFilter] = React.useState<"all" | TaskStatus>("all");
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState<TaskSort>("deadline");
  const [openId, setOpenId] = React.useState<string | null>(initialOpenTaskId);
  const [showDone, setShowDone] = React.useState(false);
  const [projectFilter, setProjectFilter] = React.useState("all");
  const [priorityFilter, setPriorityFilter] = React.useState<"all" | "high" | "medium" | "low">("all");
  React.useEffect(() => setTasks(initial), [initial]);

  const projectById = React.useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const q = query.trim().toLowerCase();
  const matches = (t: Task) =>
    (!q || t.title.toLowerCase().includes(q) || (projectById.get(t.project_id)?.name.toLowerCase().includes(q) ?? false)) &&
    (projectFilter === "all" || t.project_id === projectFilter) &&
    (priorityFilter === "all" || t.priority === priorityFilter);
  const visible = sortTasks(tasks.filter((t) => (filter === "all" || t.status === filter) && matches(t)), sort);
  const filtersActive = q !== "" || projectFilter !== "all" || priorityFilter !== "all";

  const counts = {
    all: tasks.length,
    todo: tasks.filter((t) => t.status === "todo").length,
    in_progress: tasks.filter((t) => t.status === "in_progress").length,
    done: tasks.filter((t) => t.status === "done").length,
  };

  async function quickComplete(t: Task) {
    const next: TaskStatus = t.status === "done" ? "todo" : "done";
    setTasks((ts) => ts.map((x) => (x.id === t.id ? { ...x, status: next } : x)));
    const res = await updateTaskAction(workspaceId, t.id, { status: next });
    if (!res.ok) {
      toast.error(res.error);
      setTasks((ts) => ts.map((x) => (x.id === t.id ? t : x)));
    } else if (next === "done") toast.success("Keren! Tugas selesai ✅");
  }

  const openTask = openId ? (tasks.find((t) => t.id === openId) ?? null) : null;
  const setOpen = (id: string | null) => {
    setOpenId(id);
    if (!id && initialOpenTaskId) router.replace(pathname);
  };

  // Each task appears in exactly one section.
  const bucket = (t: Task) =>
    t.status === "done" ? "done"
    : t.due_date && daysUntil(t.due_date, today) < 0 ? "overdue"
    : t.due_date === today ? "today"
    : t.status === "in_progress" ? "in_progress"
    : "upcoming";
  const sections: { key: string; title: string; tone?: string; items: Task[] }[] =
    filter === "all"
      ? [
          { key: "overdue", title: "Terlambat", tone: "text-rose-600", items: visible.filter((t) => bucket(t) === "overdue") },
          { key: "today", title: "Tenggat hari ini", tone: "text-amber-700", items: visible.filter((t) => bucket(t) === "today") },
          { key: "in_progress", title: "Dikerjakan", tone: "text-primary", items: visible.filter((t) => bucket(t) === "in_progress") },
          { key: "upcoming", title: "Mendatang", items: visible.filter((t) => bucket(t) === "upcoming") },
          { key: "done", title: "Selesai", tone: "text-emerald-700", items: visible.filter((t) => bucket(t) === "done") },
        ]
      : [{ key: filter, title: "", items: visible }];
  const summary = {
    overdue: tasks.filter((t) => bucket(t) === "overdue").length,
    today: tasks.filter((t) => bucket(t) === "today").length,
    week: tasks.filter((t) => t.status !== "done" && t.due_date && daysUntil(t.due_date, today) >= 0 && daysUntil(t.due_date, today) <= 7).length,
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented
          ariaLabel="Saring per status"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Semua", count: counts.all },
            { value: "todo", label: "Belum Dikerjakan", count: counts.todo },
            { value: "in_progress", label: "Dikerjakan", count: counts.in_progress },
            { value: "done", label: "Selesai", count: counts.done },
          ]}
        />
        <div className="flex flex-1 gap-2 lg:justify-end">
          <div className="relative flex-1 lg:max-w-[260px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari tugas atau proyek…" className="h-9 pl-9" aria-label="Cari tugas saya" />
          </div>
          <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as TaskSort)} className="h-9 w-auto" aria-label="Urutkan tugas">
            <option value="deadline">Urut: Tenggat</option>
            <option value="priority">Urut: Prioritas</option>
            <option value="recent">Urut: Baru diubah</option>
          </NativeSelect>
        </div>
      </div>
      <div className="-mt-1 flex flex-wrap items-center gap-2">
        <NativeSelect value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="h-9 w-auto max-w-[260px]" aria-label="Saring per proyek">
          <option value="all">Semua proyek</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
        </NativeSelect>
        <NativeSelect value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as typeof priorityFilter)} className="h-9 w-auto" aria-label="Saring per prioritas">
          <option value="all">Semua prioritas</option>
          <option value="high">Tinggi</option>
          <option value="medium">Sedang</option>
          <option value="low">Rendah</option>
        </NativeSelect>
        {filtersActive && (
          <button className="text-[13px] font-semibold text-primary hover:underline" onClick={() => { setQuery(""); setProjectFilter("all"); setPriorityFilter("all"); }}>
            Bersihkan filter
          </button>
        )}
        <p className="ml-auto text-[13px] text-muted-foreground">
          {summary.overdue > 0 && <span className="font-semibold text-rose-600">{summary.overdue} terlambat · </span>}
          {summary.today > 0 && <span className="font-semibold text-amber-700">{summary.today} tenggat hari ini · </span>}
          {summary.week} tenggat minggu ini
        </p>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          emoji="🧘"
          title="Belum ada tugas untukmu"
          description="Tugas yang diberikan rekan (atau kamu ambil sendiri) muncul di sini."
          action={<Link href={`/w/${workspaceId}/projects`} className="text-sm font-semibold text-primary hover:underline">Lihat proyek →</Link>}
        />
      ) : visible.length === 0 ? (
        <EmptyState compact emoji="🔍" title="Tidak ada yang cocok" description="Coba filter atau kata kunci lain." />
      ) : (
        sections.map((s) => {
          if (s.items.length === 0) return null;
          const collapsible = s.key === "done" && filter === "all";
          const hidden = collapsible && !showDone;
          return (
            <section key={s.key} className="rounded-2xl border bg-card shadow-soft">
              {s.title && (
                <button
                  type="button"
                  disabled={!collapsible}
                  onClick={() => setShowDone((v) => !v)}
                  className="flex w-full items-center gap-2 px-4 pt-3.5 pb-2 text-left"
                  aria-expanded={collapsible ? !hidden : undefined}
                >
                  <h2 className={cn("text-[13px] font-bold uppercase tracking-wider text-muted-foreground", s.tone)}>{s.title}</h2>
                  <span className="rounded-full bg-muted px-1.5 text-[11px] font-bold tabular-nums text-muted-foreground">{s.items.length}</span>
                  {collapsible && <ChevronDown className={cn("ml-auto size-4 text-muted-foreground transition", !hidden && "rotate-180")} />}
                </button>
              )}
              {!hidden && (
                <ul className="flex flex-col px-2 pb-2">
                  {s.items.map((t) => {
                    const p = projectById.get(t.project_id);
                    const done = t.status === "done";
                    return (
                      <li key={t.id} className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-muted/60">
                        <button
                          type="button"
                          onClick={() => quickComplete(t)}
                          className={cn(
                            "grid size-5 shrink-0 place-items-center rounded-full border-2 transition",
                            done ? "border-emerald-500 bg-emerald-500 text-white" : "border-[#cfcadf] hover:border-emerald-500",
                          )}
                          aria-label={done ? `Tandai "${t.title}" belum selesai` : `Tandai "${t.title}" selesai`}
                          aria-pressed={done}
                        >
                          {done && <Check className="size-3" strokeWidth={3.5} />}
                        </button>
                        <button type="button" onClick={() => setOpen(t.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                          <span className="min-w-0 flex-1">
                            <span className={cn("block truncate text-sm font-semibold", done && "text-muted-foreground line-through decoration-muted-foreground/40")}>{t.title}</span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                              {p && <IconTile icon={p.icon} color={p.color} size="sm" className="size-4 rounded text-[9px] ring-0" />}
                              <span className="truncate">{p?.name}</span>
                              <span className="hidden sm:inline">· <StatusPill status={t.status} /></span>
                            </span>
                          </span>
                          <span className="hidden sm:block"><PriorityBadge priority={t.priority} /></span>
                          <DueChip date={t.due_date} status={t.status} today={today} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })
      )}

      <TaskDetailSheet
        task={openTask}
        open={openTask !== null}
        onOpenChange={(o) => !o && setOpen(null)}
        workspaceId={workspaceId}
        members={members}
        currentUserId={currentUserId}
        role={role}
        projectLabel={
          openTask && projectById.get(openTask.project_id) ? (
            <Link href={`/w/${workspaceId}/projects/${openTask.project_id}/board`} className="truncate hover:text-primary">
              {projectById.get(openTask.project_id)!.icon} {projectById.get(openTask.project_id)!.name}
            </Link>
          ) : null
        }
        onUpdated={(task) => setTasks((ts) => (task.assignee_id === currentUserId ? ts.map((t) => (t.id === task.id ? task : t)) : ts.filter((t) => t.id !== task.id)))}
        onDeleted={(id) => setTasks((ts) => ts.filter((t) => t.id !== id))}
      />
    </div>
  );
}
