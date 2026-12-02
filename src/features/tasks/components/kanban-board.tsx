"use client";

import * as React from "react";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { TASK_STATUS, TASK_STATUS_KEYS } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { TASK_COLUMNS_CLIENT } from "@/lib/task-columns";
import type { Member, Task, TaskStatus, WorkspaceRole } from "@/lib/types";
import { cn, positionBetween } from "@/lib/utils";
import { moveTaskAction } from "../actions";
import { SortableTaskCard, TaskCardView } from "./task-card";
import { TaskDetailSheet, canEditTask } from "./task-detail-sheet";
import { TaskFormDialog } from "./task-form-dialog";

type Columns = Record<TaskStatus, string[]>;

function buildColumns(tasks: Task[]): Columns {
  const cols: Columns = { todo: [], in_progress: [], done: [] };
  [...tasks].sort((a, b) => a.position - b.position).forEach((t) => cols[t.status].push(t.id));
  return cols;
}

function findContainer(cols: Columns, id: string): TaskStatus | null {
  if (id.startsWith("col:")) return id.slice(4) as TaskStatus;
  return TASK_STATUS_KEYS.find((s) => cols[s].includes(id)) ?? null;
}

interface KanbanBoardProps {
  workspaceId: string;
  projectId: string;
  projectName: string;
  initialTasks: Task[];
  members: Member[];
  currentUserId: string;
  role: WorkspaceRole;
  today: string;
  initialOpenTaskId?: string | null;
}

export function KanbanBoard({ workspaceId, projectId, projectName, initialTasks, members, currentUserId, role, today, initialOpenTaskId = null }: KanbanBoardProps) {
  const [tasks, setTasks] = React.useState<Task[]>(initialTasks);
  const [columns, setColumns] = React.useState<Columns>(() => buildColumns(initialTasks));
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [savingIds, setSavingIds] = React.useState<Set<string>>(new Set());
  const [openTaskId, setOpenTaskId] = React.useState<string | null>(initialOpenTaskId);
  React.useEffect(() => {
    if (initialOpenTaskId) setOpenTaskId(initialOpenTaskId);
  }, [initialOpenTaskId]);
  const [createStatus, setCreateStatus] = React.useState<TaskStatus | null>(null);
  const [query, setQuery] = React.useState("");
  const [who, setWho] = React.useState<"all" | "mine" | "unassigned">("all");
  const [priority, setPriority] = React.useState<"all" | "high" | "medium" | "low">("all");

  const snapshot = React.useRef<{ tasks: Task[]; columns: Columns } | null>(null);
  const busy = React.useRef(false);
  busy.current = activeId !== null || savingIds.size > 0;

  const taskById = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const memberById = React.useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);

  const replaceAll = React.useCallback((next: Task[]) => {
    setTasks(next);
    setColumns(buildColumns(next));
  }, []);

  // Server re-render (after any mutation) gives us fresh data.
  React.useEffect(() => {
    if (!busy.current) replaceAll(initialTasks);
  }, [initialTasks, replaceAll]);

  // Realtime: teammates' changes appear without refreshing.
  React.useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refetch = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (busy.current) return;
        const { data } = await supabase.from("tasks").select(TASK_COLUMNS_CLIENT).eq("project_id", projectId);
        if (data && !busy.current) replaceAll(data as Task[]);
      }, 250);
    };
    const unsubscribe = subscribeAuthed(supabase, `tasks:${projectId}`, (ch) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `project_id=eq.${projectId}` }, refetch),
    );
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [projectId, replaceAll]);

  // Warn before closing the tab while a move is still saving.
  React.useEffect(() => {
    if (savingIds.size === 0) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [savingIds.size]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const q = query.trim().toLowerCase();
  const isVisible = React.useCallback(
    (t: Task) =>
      (!q || t.title.toLowerCase().includes(q) || (t.description ?? "").toLowerCase().includes(q)) &&
      (who === "all" || (who === "mine" ? t.assignee_id === currentUserId : t.assignee_id === null)) &&
      (priority === "all" || t.priority === priority),
    [q, who, priority, currentUserId],
  );
  const filtered = q !== "" || who !== "all" || priority !== "all";

  function onDragStart(e: DragStartEvent) {
    snapshot.current = { tasks, columns };
    setActiveId(String(e.active.id));
  }

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const activeKey = String(active.id);
    const overKey = String(over.id);
    setColumns((cols) => {
      const from = findContainer(cols, activeKey);
      const to = findContainer(cols, overKey);
      if (!from || !to || from === to) return cols;
      const fromItems = cols[from].filter((id) => id !== activeKey);
      const toItems = [...cols[to]];
      const overIndex = overKey.startsWith("col:") ? toItems.length : toItems.indexOf(overKey);
      toItems.splice(overIndex < 0 ? toItems.length : overIndex, 0, activeKey);
      return { ...cols, [from]: fromItems, [to]: toItems };
    });
  }

  async function onDragEnd({ active, over }: DragEndEvent) {
    const activeKey = String(active.id);
    setActiveId(null);
    const before = snapshot.current;
    snapshot.current = null;
    if (!over || !before) {
      if (before) setColumns(before.columns);
      return;
    }

    // Final order within the destination column.
    let cols = columns;
    const container = findContainer(cols, activeKey);
    if (!container) return;
    const overKey = String(over.id);
    if (!overKey.startsWith("col:") && cols[container].includes(overKey)) {
      const oldIndex = cols[container].indexOf(activeKey);
      const newIndex = cols[container].indexOf(overKey);
      if (oldIndex !== newIndex) cols = { ...cols, [container]: arrayMove(cols[container], oldIndex, newIndex) };
    }
    setColumns(cols);

    const original = before.tasks.find((t) => t.id === activeKey);
    if (!original) return;
    const list = cols[container];
    const idx = list.indexOf(activeKey);
    const prevOrig = before.columns[original.status];
    if (container === original.status && prevOrig.indexOf(activeKey) === idx) return; // no change

    const prev = idx > 0 ? taskById.get(list[idx - 1]!) : undefined;
    const next = idx < list.length - 1 ? taskById.get(list[idx + 1]!) : undefined;
    const position = positionBetween(prev?.position, next?.position);
    const optimistic: Task = { ...original, status: container, position, completed_at: container === "done" ? new Date().toISOString() : null };
    setTasks((ts) => ts.map((t) => (t.id === activeKey ? optimistic : t)));
    setSavingIds((s) => new Set(s).add(activeKey));

    const res = await moveTaskAction(workspaceId, { taskId: activeKey, status: container, position });
    setSavingIds((s) => {
      const n = new Set(s);
      n.delete(activeKey);
      return n;
    });
    if (!res.ok) {
      toast.error(res.error, { description: "Perubahanmu dikembalikan." });
      setTasks(before.tasks);
      setColumns(before.columns);
      return;
    }
    setTasks((ts) => ts.map((t) => (t.id === activeKey ? res.data : t)));
    if (container === "done" && original.status !== "done") toast.success("Keren! Tugas selesai ✅");
  }

  function onDragCancel() {
    if (snapshot.current) {
      setColumns(snapshot.current.columns);
      setTasks(snapshot.current.tasks);
    }
    snapshot.current = null;
    setActiveId(null);
  }

  const activeTask = activeId ? taskById.get(activeId) : undefined;
  const openTask = openTaskId ? (taskById.get(openTaskId) ?? null) : null;

  return (
    <div className="flex min-h-0 flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari tugas…" className="h-9 pl-9" aria-label="Cari tugas" />
        </div>
        <div className="flex gap-2">
          <NativeSelect value={who} onChange={(e) => setWho(e.target.value as typeof who)} className="h-9 w-auto min-w-[136px]" aria-label="Saring per penanggung jawab">
            <option value="all">Semua orang</option>
            <option value="mine">Ditugaskan ke saya</option>
            <option value="unassigned">Belum ada PIC</option>
          </NativeSelect>
          <NativeSelect value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="h-9 w-auto min-w-[124px]" aria-label="Saring per prioritas">
            <option value="all">Semua prioritas</option>
            <option value="high">Tinggi</option>
            <option value="medium">Sedang</option>
            <option value="low">Rendah</option>
          </NativeSelect>
          {filtered && (
            <Button variant="ghost" size="sm" className="h-9" onClick={() => { setQuery(""); setWho("all"); setPriority("all"); }}>
              <X /> Bersihkan
            </Button>
          )}
        </div>
        <Button className="sm:ml-auto" onClick={() => setCreateStatus("todo")}>
          <Plus /> Tugas baru
        </Button>
      </div>

      {/* Board */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          screenReaderInstructions: { draggable: "Tekan spasi atau enter untuk mengangkat tugas. Pakai tombol panah untuk memindahkan antar kolom, lalu tekan spasi atau enter untuk meletakkan." },
        }}
      >
        <div className="scrollbar-thin -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0 md:grid md:snap-none md:grid-cols-3 md:overflow-visible">
          {TASK_STATUS_KEYS.map((status) => {
            const ids = columns[status].filter((id) => {
              const t = taskById.get(id);
              return t ? isVisible(t) : false;
            });
            return (
              <KanbanColumn key={status} status={status} ids={ids} total={columns[status].length} onAdd={() => setCreateStatus(status)} filtered={filtered}>
                {ids.map((id) => {
                  const t = taskById.get(id)!;
                  return (
                    <SortableTaskCard
                      key={id}
                      task={{ ...t, status }}
                      assignee={t.assignee_id ? memberById.get(t.assignee_id) : undefined}
                      today={today}
                      editable={canEditTask(t, currentUserId, role)}
                      saving={savingIds.has(id)}
                      onOpen={(task) => setOpenTaskId(task.id)}
                    />
                  );
                })}
              </KanbanColumn>
            );
          })}
        </div>
        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }}>
          {activeTask ? (
            <TaskCardView
              task={activeTask}
              assignee={activeTask.assignee_id ? memberById.get(activeTask.assignee_id) : undefined}
              today={today}
              editable
              overlay
              onOpen={() => {}}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      <TaskFormDialog
        workspaceId={workspaceId}
        projectId={projectId}
        members={members}
        open={createStatus !== null}
        defaultStatus={createStatus ?? "todo"}
        onOpenChange={(o) => !o && setCreateStatus(null)}
        onCreated={(task) => {
          setTasks((ts) => (ts.some((t) => t.id === task.id) ? ts : [...ts, task]));
          setColumns((cols) => (cols[task.status].includes(task.id) ? cols : { ...cols, [task.status]: [...cols[task.status], task.id] }));
        }}
      />

      <TaskDetailSheet
        task={openTask}
        open={openTask !== null}
        onOpenChange={(o) => !o && setOpenTaskId(null)}
        workspaceId={workspaceId}
        members={members}
        currentUserId={currentUserId}
        role={role}
        projectLabel={<span className="truncate">{projectName}</span>}
        onUpdated={(task) => replaceAll(tasks.map((t) => (t.id === task.id ? task : t)))}
        onDeleted={(id) => replaceAll(tasks.filter((t) => t.id !== id))}
      />
    </div>
  );
}

function KanbanColumn({
  status, ids, total, children, onAdd, filtered,
}: { status: TaskStatus; ids: string[]; total: number; children: React.ReactNode; onAdd: () => void; filtered: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status}`, data: { type: "column", status } });
  const s = TASK_STATUS[status];
  return (
    <section
      aria-label={`Kolom ${s.label}`}
      className={cn(
        "flex w-[84vw] max-w-[360px] shrink-0 snap-center flex-col rounded-2xl border border-transparent p-2 transition-colors sm:w-[320px] md:w-auto md:max-w-none",
        s.tint,
        isOver && "border-primary/30 bg-primary-soft/60",
      )}
    >
      <header className="flex items-center gap-2 px-2 pt-1 pb-2.5">
        <span className={cn("size-2.5 rounded-full", s.dot)} />
        <h2 className="text-sm font-bold">{s.label}</h2>
        <span className="rounded-full bg-card px-2 text-xs font-bold tabular-nums text-muted-foreground ring-1 ring-border">
          {filtered && ids.length !== total ? `${ids.length}/${total}` : total}
        </span>
        <button onClick={onAdd} className="ml-auto rounded-md p-1 text-muted-foreground transition hover:bg-card hover:text-foreground" aria-label={`Tambah tugas ke ${s.label}`}>
          <Plus className="size-4" />
        </button>
      </header>
      <SortableContext id={`col:${status}`} items={ids} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="flex min-h-[140px] flex-1 flex-col gap-2 rounded-xl md:max-h-[calc(100dvh-300px)] md:min-h-[320px] md:overflow-y-auto md:scrollbar-thin md:p-0.5">
          {children}
          {ids.length === 0 && (
            <button
              onClick={onAdd}
              className="flex flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#d9d5e8] px-4 py-8 text-center text-[13px] text-muted-foreground transition hover:border-primary/40 hover:bg-card/60 hover:text-foreground"
            >
              {filtered ? "Tidak ada tugas yang cocok" : status === "done" ? "Taruh tugas selesai di sini 🎯" : "Belum ada tugas — tambah satu"}
            </button>
          )}
        </div>
      </SortableContext>
      <button onClick={onAdd} className="mt-2 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-muted-foreground transition hover:bg-card hover:text-foreground">
        <Plus className="size-4" /> Tambah tugas
      </button>
    </section>
  );
}
