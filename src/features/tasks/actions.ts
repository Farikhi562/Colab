"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { TASK_COLUMNS } from "@/lib/data/projects";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import type { ActionResult, Task, TaskComment } from "@/lib/types";
import { commentSchema, moveTaskSchema, taskPatchSchema, taskSchema, uuid } from "@/lib/validation";

function revalidateTaskViews(workspaceId: string, projectId?: string) {
  revalidatePath(`/w/${workspaceId}`, "page");
  revalidatePath(`/w/${workspaceId}/my-tasks`, "page");
  if (projectId) revalidatePath(`/w/${workspaceId}/projects/${projectId}`, "layout");
}

export async function createTaskAction(workspaceId: string, projectId: string, input: unknown): Promise<ActionResult<Task>> {
  if (!uuid.safeParse(projectId).success) return fail("Proyek tidak valid");
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  // New tasks go to the bottom of their column.
  const { data: last } = await supabase
    .from("tasks")
    .select("position")
    .eq("project_id", projectId)
    .eq("status", parsed.data.status)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      project_id: projectId,
      title: parsed.data.title,
      description: parsed.data.description,
      assignee_id: parsed.data.assigneeId,
      priority: parsed.data.priority,
      status: parsed.data.status,
      due_date: parsed.data.dueDate,
      position: ((last?.position as number | undefined) ?? 0) + 1024,
    })
    .select(TASK_COLUMNS)
    .single();
  if (error || !data) return fail(friendlyDbError(error));
  revalidateTaskViews(workspaceId, projectId);
  return { ok: true, data: data as Task, message: "Tugas dibuat" };
}

const PATCH_COLUMNS: Record<string, string> = {
  title: "title",
  description: "description",
  assigneeId: "assignee_id",
  priority: "priority",
  status: "status",
  dueDate: "due_date",
};

export async function updateTaskAction(workspaceId: string, taskId: string, patch: unknown): Promise<ActionResult<Task>> {
  if (!uuid.safeParse(taskId).success) return fail("Tugas tidak valid");
  const parsed = taskPatchSchema.safeParse(patch);
  if (!parsed.success) return zodFail(parsed.error);
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    // Only include fields that were actually sent.
    if (PATCH_COLUMNS[k] && (patch as Record<string, unknown>)[k] !== undefined) row[PATCH_COLUMNS[k]] = v;
  }
  if (Object.keys(row).length === 0) return fail("Tidak ada yang diperbarui");
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update(row).eq("id", taskId).select(TASK_COLUMNS);
  if (error) return fail(friendlyDbError(error));
  const task = data?.[0] as Task | undefined;
  if (!task) return fail("Kamu hanya bisa mengubah tugas yang kamu buat atau ditugaskan kepadamu.");
  revalidateTaskViews(workspaceId, task.project_id);
  return { ok: true, data: task };
}

export async function moveTaskAction(workspaceId: string, input: unknown): Promise<ActionResult<Task>> {
  const parsed = moveTaskSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ status: parsed.data.status, position: parsed.data.position })
    .eq("id", parsed.data.taskId)
    .select(TASK_COLUMNS);
  if (error) return fail(friendlyDbError(error));
  const task = data?.[0] as Task | undefined;
  if (!task) return fail("Kamu hanya bisa memindahkan tugas yang kamu buat atau ditugaskan kepadamu.");
  revalidateTaskViews(workspaceId, task.project_id);
  return { ok: true, data: task };
}

export async function deleteTaskAction(workspaceId: string, taskId: string): Promise<ActionResult> {
  if (!uuid.safeParse(taskId).success) return fail("Tugas tidak valid");
  const supabase = await createClient();
  // Attachment rows cascade with the task; their stored files must be removed explicitly.
  const { data: files } = await supabase.from("project_resources").select("storage_path").eq("task_id", taskId).not("storage_path", "is", null);
  const { data, error } = await supabase.from("tasks").delete().eq("id", taskId).select("id, project_id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik, admin, atau pembuat tugas yang bisa menghapusnya.");
  const paths = (files ?? []).map((f) => f.storage_path as string);
  if (paths.length) await supabase.storage.from("project-files").remove(paths);
  revalidateTaskViews(workspaceId, data[0]?.project_id as string);
  return { ok: true, data: undefined, message: "Tugas dihapus" };
}

export async function addCommentAction(workspaceId: string, input: unknown): Promise<ActionResult<TaskComment>> {
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_comments")
    .insert({ task_id: parsed.data.taskId, body: parsed.data.body, mentioned_user_ids: parsed.data.mentionIds })
    .select("id, task_id, author_id, body, mentioned_user_ids, created_at, updated_at")
    .single();
  if (error || !data) return fail(friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}`, "page");
  return { ok: true, data: data as TaskComment };
}

export async function deleteCommentAction(commentId: string): Promise<ActionResult> {
  if (!uuid.safeParse(commentId).success) return fail("Komentar tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.from("task_comments").delete().eq("id", commentId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Kamu hanya bisa menghapus komentarmu sendiri.");
  return { ok: true, data: undefined };
}
