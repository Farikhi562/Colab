"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fromDateTimeLocal } from "@/lib/dates";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import type { ActionResult, ProjectStatus } from "@/lib/types";
import { PROJECT_STATUS_KEYS } from "@/lib/constants";
import { projectSchema, uuid } from "@/lib/validation";

function toRow(data: ReturnType<typeof projectSchema.parse>) {
  return {
    name: data.name,
    competition_name: data.competitionName,
    category: data.category,
    organizer: data.organizer,
    description: data.description,
    icon: data.icon,
    color: data.color,
    registration_deadline: fromDateTimeLocal(data.registrationDeadline),
    submission_deadline: fromDateTimeLocal(data.submissionDeadline),
    status: data.status,
  };
}

export async function createProjectAction(workspaceId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!uuid.safeParse(workspaceId).success) return fail("Invalid workspace");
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
  return { ok: true, data: { id: data.id as string }, message: "Project created 🎉" };
}

export async function updateProjectAction(workspaceId: string, projectId: string, input: unknown): Promise<ActionResult> {
  if (!uuid.safeParse(projectId).success) return fail("Invalid project");
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update(toRow(parsed.data)).eq("id", projectId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Only owners and admins can edit projects.");
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: undefined, message: "Project updated" };
}

export async function updateProjectStatusAction(workspaceId: string, projectId: string, status: ProjectStatus): Promise<ActionResult> {
  if (!uuid.safeParse(projectId).success || !PROJECT_STATUS_KEYS.includes(status)) return fail("Invalid request");
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update({ status }).eq("id", projectId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Only owners and admins can change project status.");
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: undefined, message: "Status updated" };
}

export async function deleteProjectAction(workspaceId: string, projectId: string): Promise<ActionResult> {
  if (!uuid.safeParse(projectId).success) return fail("Invalid project");
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").delete().eq("id", projectId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Only owners and admins can delete projects.");
  revalidatePath(`/w/${workspaceId}`, "layout");
  redirect(`/w/${workspaceId}/projects`);
}
