"use client";

import * as React from "react";
import { CalendarDays, Flag, Loader2, Send, Trash2, UserRound, CircleDot } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { TASK_PRIORITY, TASK_PRIORITY_KEYS, TASK_STATUS, TASK_STATUS_KEYS } from "@/lib/constants";
import { formatDateTime, timeAgo } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import type { Member, Task, TaskComment, WorkspaceRole } from "@/lib/types";
import { AttachmentsPanel } from "@/features/resources/components/attachments-panel";
import { MentionTextarea, activeMentionIds, type MentionRef } from "@/features/chat/components/mention-textarea";
import { MessageBody } from "@/features/chat/components/message-body";
import { addCommentAction, deleteCommentAction, deleteTaskAction, updateTaskAction } from "../actions";

export function canEditTask(task: Pick<Task, "created_by" | "assignee_id">, userId: string, role: WorkspaceRole) {
  return role === "owner" || role === "admin" || task.created_by === userId || task.assignee_id === userId;
}
export function canDeleteTask(task: Pick<Task, "created_by">, userId: string, role: WorkspaceRole) {
  return role === "owner" || role === "admin" || task.created_by === userId;
}

interface TaskDetailSheetProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  members: Member[];
  currentUserId: string;
  role: WorkspaceRole;
  projectLabel?: React.ReactNode;
  onUpdated: (task: Task) => void;
  onDeleted: (taskId: string) => void;
}

type Patch = Partial<{ title: string; description: string | null; assigneeId: string | null; priority: string; status: string; dueDate: string | null }>;

export function TaskDetailSheet({
  task, open, onOpenChange, workspaceId, members, currentUserId, role, projectLabel, onUpdated, onDeleted,
}: TaskDetailSheetProps) {
  const [saving, setSaving] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  React.useEffect(() => {
    setTitle(task?.title ?? "");
    setDescription(task?.description ?? "");
  }, [task?.id, task?.title, task?.description]);

  if (!task) return null;
  const editable = canEditTask(task, currentUserId, role);
  const deletable = canDeleteTask(task, currentUserId, role);
  const memberById = new Map(members.map((m) => [m.user_id, m]));
  const creator = task.created_by ? memberById.get(task.created_by) : undefined;
  const descDirty = (task.description ?? "") !== description;

  async function save(field: string, patch: Patch) {
    if (!task) return;
    setSaving(field);
    const res = await updateTaskAction(workspaceId, task.id, patch);
    setSaving(null);
    if (!res.ok) {
      toast.error(res.error);
      setTitle(task.title);
      setDescription(task.description ?? "");
      return;
    }
    onUpdated(res.data);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-[560px]">
        <SheetDescription className="sr-only">Detail dan komentar tugas</SheetDescription>
        <div className="flex items-center gap-2 border-b px-5 py-3.5 pr-12 text-[13px] font-semibold text-muted-foreground">
          {projectLabel}
          {saving && (
            <span className="ml-auto inline-flex items-center gap-1 text-xs text-primary">
              <Loader2 className="size-3.5 animate-spin" /> Menyimpan…
            </span>
          )}
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto">
          <div className="px-5 pt-5">
            <SheetTitle className="sr-only">{task.title}</SheetTitle>
            <Textarea
              aria-label="Judul tugas"
              value={title}
              disabled={!editable}
              rows={1}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  (e.target as HTMLTextAreaElement).blur();
                }
              }}
              onBlur={() => {
                const t = title.trim();
                if (!t) setTitle(task.title);
                else if (t !== task.title) save("title", { title: t });
              }}
              className="min-h-0 resize-none border-transparent bg-transparent px-1 py-1 text-xl font-bold shadow-none hover:border-input disabled:opacity-100 sm:text-xl"
            />

            <dl className="mt-4 grid grid-cols-[110px_1fr] items-center gap-x-3 gap-y-2.5 text-sm">
              <dt className="flex items-center gap-2 font-medium text-muted-foreground"><CircleDot className="size-4" /> Status</dt>
              <dd>
                <NativeSelect
                  aria-label="Status"
                  value={task.status}
                  disabled={!editable || saving === "status"}
                  onChange={(e) => save("status", { status: e.target.value })}
                  className="h-9 w-full max-w-[220px]"
                >
                  {TASK_STATUS_KEYS.map((s) => <option key={s} value={s}>{TASK_STATUS[s].label}</option>)}
                </NativeSelect>
              </dd>
              <dt className="flex items-center gap-2 font-medium text-muted-foreground"><Flag className="size-4" /> Prioritas</dt>
              <dd>
                <NativeSelect
                  aria-label="Prioritas"
                  value={task.priority}
                  disabled={!editable || saving === "priority"}
                  onChange={(e) => save("priority", { priority: e.target.value })}
                  className="h-9 w-full max-w-[220px]"
                >
                  {[...TASK_PRIORITY_KEYS].reverse().map((p) => <option key={p} value={p}>{TASK_PRIORITY[p].label}</option>)}
                </NativeSelect>
              </dd>
              <dt className="flex items-center gap-2 font-medium text-muted-foreground"><UserRound className="size-4" /> Penanggung jawab</dt>
              <dd>
                <NativeSelect
                  aria-label="Penanggung jawab"
                  value={task.assignee_id ?? "unassigned"}
                  disabled={!editable || saving === "assignee"}
                  onChange={(e) => save("assignee", { assigneeId: e.target.value === "unassigned" ? null : e.target.value })}
                  className="h-9 w-full max-w-[220px]"
                >
                  <option value="unassigned">Belum ada PIC</option>
                  {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.profile.full_name || m.profile.email}</option>)}
                </NativeSelect>
              </dd>
              <dt className="flex items-center gap-2 font-medium text-muted-foreground"><CalendarDays className="size-4" /> Tanggal tenggat</dt>
              <dd>
                <Input
                  aria-label="Tanggal tenggat"
                  type="date"
                  value={task.due_date ?? ""}
                  disabled={!editable || saving === "due"}
                  onChange={(e) => save("due", { dueDate: e.target.value || null })}
                  className="h-9 w-full max-w-[220px]"
                />
              </dd>
            </dl>

            <div className="mt-6">
              <label htmlFor="task-desc" className="text-[13px] font-bold">Deskripsi</label>
              <Textarea
                id="task-desc"
                value={description}
                disabled={!editable}
                maxLength={5000}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={editable ? "Tambahkan detail, tautan, atau daftar periksa…" : "Tanpa deskripsi"}
                rows={5}
                className="mt-2"
              />
              {descDirty && editable && (
                <div className="mt-2 flex justify-end gap-2 animate-fade-up">
                  <Button size="sm" variant="ghost" onClick={() => setDescription(task.description ?? "")}>Buang</Button>
                  <Button size="sm" loading={saving === "description"} onClick={() => save("description", { description: description.trim() || null })}>
                    Simpan deskripsi
                  </Button>
                </div>
              )}
            </div>

            <div className="mt-6">
              <AttachmentsPanel projectId={task.project_id} taskId={task.id} members={memberById} currentUserId={currentUserId} role={role} />
            </div>

            <p className="mt-4 text-xs text-muted-foreground">
              Dibuat oleh <span className="font-semibold text-foreground/80">{creator?.profile.full_name ?? "mantan anggota"}</span> · {formatDateTime(task.created_at)}
              <br />
              Terakhir diubah {timeAgo(task.updated_at)}
              {!editable && <span className="mt-1 block text-amber-700">Hanya lihat — hanya admin, pembuat, atau penanggung jawab yang bisa mengubah tugas ini.</span>}
            </p>
          </div>

          <CommentsSection taskId={task.id} workspaceId={workspaceId} members={memberById} memberList={members} currentUserId={currentUserId} role={role} />
        </div>

        {deletable && (
          <div className="flex justify-end border-t px-5 py-3">
            <Button variant="destructive-ghost" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Hapus tugas
            </Button>
          </div>
        )}

        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Hapus tugas ini?"
          description={`"${task.title}" beserta komentarnya akan dihapus permanen.`}
          confirmLabel="Hapus tugas"
          destructive
          onConfirm={async () => {
            const res = await deleteTaskAction(workspaceId, task.id);
            if (!res.ok) {
              toast.error(res.error);
              return;
            }
            toast.success("Tugas dihapus");
            setConfirmDelete(false);
            onOpenChange(false);
            onDeleted(task.id);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

function CommentsSection({
  taskId, workspaceId, members, memberList, currentUserId, role,
}: { taskId: string; workspaceId: string; members: Map<string, Member>; memberList: Member[]; currentUserId: string; role: WorkspaceRole }) {
  const [mentions, setMentions] = React.useState<MentionRef[]>([]);
  const [comments, setComments] = React.useState<TaskComment[] | null>(null);
  const [body, setBody] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [loadError, setLoadError] = React.useState(false);

  const load = React.useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("task_comments")
      .select("id, task_id, author_id, body, mentioned_user_ids, created_at, updated_at")
      .eq("task_id", taskId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) setLoadError(true);
    else {
      setLoadError(false);
      setComments((data ?? []) as TaskComment[]);
    }
  }, [taskId]);

  React.useEffect(() => {
    setComments(null);
    load();
    return subscribeAuthed(createClient(), `comments:${taskId}`, (ch) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table: "task_comments", filter: `task_id=eq.${taskId}` }, () => load()),
    );
  }, [taskId, load]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    const res = await addCommentAction(workspaceId, { taskId, body: text, mentionIds: activeMentionIds(text, mentions) });
    setSending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setBody("");
    setMentions([]);
    setComments((c) => (c && !c.some((x) => x.id === res.data.id) ? [...c, res.data] : c));
  }

  async function remove(id: string) {
    const prev = comments;
    setComments((c) => c?.filter((x) => x.id !== id) ?? null);
    const res = await deleteCommentAction(id);
    if (!res.ok) {
      toast.error(res.error);
      setComments(prev);
    }
  }

  return (
    <section className="mt-6 border-t bg-muted/30 px-5 py-5" aria-label="Komentar">
      <h3 className="text-[13px] font-bold">
        Diskusi {comments && comments.length > 0 && <span className="text-muted-foreground">· {comments.length}</span>}
      </h3>
      <div className="mt-3 flex flex-col gap-3">
        {comments === null && !loadError && (
          <>
            <Skeleton className="h-14 rounded-xl" />
            <Skeleton className="h-14 rounded-xl" />
          </>
        )}
        {loadError && (
          <p className="text-sm text-destructive">
            Gagal memuat komentar. <button className="font-semibold underline" onClick={load}>Coba lagi</button>
          </p>
        )}
        {comments?.length === 0 && <p className="text-sm text-muted-foreground">Belum ada komentar. Mulai diskusinya 💬</p>}
        {comments?.map((c) => {
          const author = c.author_id ? members.get(c.author_id) : undefined;
          const canDelete = c.author_id === currentUserId || role === "owner" || role === "admin";
          return (
            <div key={c.id} className="group flex gap-2.5 animate-fade-up">
              <UserAvatar name={author?.profile.full_name ?? "Mantan anggota"} src={author?.profile.avatar_url} seed={c.author_id ?? "x"} size="sm" />
              <div className="min-w-0 flex-1 rounded-xl rounded-tl-sm border bg-card px-3 py-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-[13px] font-bold">{author?.profile.full_name ?? "Mantan anggota"}</span>
                  <span className="text-xs text-muted-foreground">{timeAgo(c.created_at)}</span>
                  {canDelete && (
                    <button
                      onClick={() => remove(c.id)}
                      className="ml-auto rounded p-0.5 text-muted-foreground opacity-0 transition hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
                      aria-label="Hapus komentar"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
                <MessageBody body={c.body} mentionIds={c.mentioned_user_ids ?? []} members={members} currentUserId={currentUserId} className="mt-0.5 text-sm" />
              </div>
            </div>
          );
        })}
      </div>
      <form onSubmit={send} className="mt-4 flex items-end gap-2">
        <div className="flex min-h-[44px] flex-1 rounded-lg border border-input bg-card px-3 py-2 focus-within:border-primary focus-within:shadow-ring">
          <MentionTextarea
            aria-label="Tulis komentar"
            value={body}
            onValueChange={setBody}
            members={memberList}
            mentions={mentions}
            onMentionsChange={setMentions}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
            }}
            placeholder="Tulis komentar… @ untuk menyebut (Ctrl/⌘ + Enter)"
            maxLength={2000}
            maxRows={6}
            className="text-sm"
          />
        </div>
        <Button type="submit" size="icon" loading={sending} disabled={!body.trim()} aria-label="Kirim komentar">
          {!sending && <Send />}
        </Button>
      </form>
    </section>
  );
}
