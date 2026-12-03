"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fromDateTimeLocal } from "@/lib/dates";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import type { ActionResult, ProjectStatus } from "@/lib/types";
import { PROJECT_STATUS_KEYS } from "@/lib/constants";
import { projectPlanSchema, projectSchema, uuid } from "@/lib/validation";

function toRow(data: ReturnType<typeof projectSchema.parse>) {
  return {
    name: data.name,
    competition_name: data.competitionName,
    category: data.category,
    organizer: data.organizer,
    description: data.description,
    ...(data.competitionInfo === undefined ? {} : { competition_info: data.competitionInfo || null }),
    icon: data.icon,
    color: data.color,
    registration_deadline: fromDateTimeLocal(data.registrationDeadline),
    submission_deadline: fromDateTimeLocal(data.submissionDeadline),
    status: data.status,
  };
}

export async function createProjectAction(workspaceId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!uuid.safeParse(workspaceId).success) return fail("Ruang kerja tidak valid");
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .insert({ workspace_id: workspaceId, ...toRow(parsed.data) })
    .select("id")
    .single();
  if (error || !data) return fail(friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: { id: data.id as string }, message: "Proyek dibuat 🎉" };
}

export async function updateProjectAction(workspaceId: string, projectId: string, input: unknown): Promise<ActionResult> {
  if (!uuid.safeParse(projectId).success) return fail("Proyek tidak valid");
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update(toRow(parsed.data)).eq("id", projectId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik dan admin yang bisa mengubah proyek.");
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: undefined, message: "Proyek diperbarui" };
}

export async function updateProjectStatusAction(workspaceId: string, projectId: string, status: ProjectStatus): Promise<ActionResult> {
  if (!uuid.safeParse(projectId).success || !PROJECT_STATUS_KEYS.includes(status)) return fail("Permintaan tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update({ status }).eq("id", projectId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik dan admin yang bisa mengubah status proyek.");
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: undefined, message: "Status diperbarui" };
}

export async function deleteProjectAction(workspaceId: string, projectId: string): Promise<ActionResult> {
  if (!uuid.safeParse(projectId).success) return fail("Proyek tidak valid");
  const supabase = await createClient();
  const { data: files } = await supabase.from("project_resources").select("storage_path").eq("project_id", projectId).not("storage_path", "is", null);
  const { data, error } = await supabase.from("projects").delete().eq("id", projectId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik dan admin yang bisa menghapus proyek.");
  // Stored files aren't removed by the database cascade; clean them up in batches.
  const paths = (files ?? []).map((f) => f.storage_path as string);
  for (let i = 0; i < paths.length; i += 100) await supabase.storage.from("project-files").remove(paths.slice(i, i + 100));
  revalidatePath(`/w/${workspaceId}`, "layout");
  redirect(`/w/${workspaceId}/projects`);
}

/** Create a project together with a customised template plan, atomically. */
export async function createProjectWithPlanAction(workspaceId: string, input: unknown, planInput: unknown): Promise<ActionResult<{ id: string }>> {
  if (!uuid.safeParse(workspaceId).success) return fail("Ruang kerja tidak valid");
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const plan = projectPlanSchema.safeParse(planInput);
  if (!plan.success) return zodFail(plan.error);
  const row = toRow(parsed.data);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_project_with_plan", {
    _workspace_id: workspaceId,
    _project: row,
    _milestones: plan.data.milestones.map((m) => ({ title: m.title, due_date: m.dueDate })),
    // Deliverables are due at the end of their day, in the app timezone.
    _deliverables: plan.data.deliverables.map((d) => ({ title: d.title, due_at: d.dueDate ? fromDateTimeLocal(`${d.dueDate}T23:59`) : null })),
    _tasks: plan.data.tasks.map((t) => ({ title: t.title, priority: t.priority, due_date: t.dueDate })),
  });
  if (error || !data) return fail(error?.code === "42501" || error?.message.includes("row-level") ? "Hanya pemilik dan admin yang bisa membuat proyek." : friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: { id: data as string }, message: "Proyek dibuat dari templat 🎉" };
}
