"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import type { ActionResult, MilestoneStatus } from "@/lib/types";
import { MILESTONE_STATUS_KEYS } from "@/lib/constants";
import { milestoneSchema, uuid } from "@/lib/validation";

const path = (w: string, p: string) => `/w/${w}/projects/${p}`;

export async function createMilestoneAction(workspaceId: string, projectId: string, input: unknown): Promise<ActionResult> {
  if (!uuid.safeParse(projectId).success) return fail("Proyek tidak valid");
  const parsed = milestoneSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("project_milestones")
    .select("position")
    .eq("project_id", projectId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("project_milestones").insert({
    project_id: projectId,
    title: parsed.data.title,
    description: parsed.data.description,
    due_date: parsed.data.dueDate,
    status: parsed.data.status,
    position: ((last?.position as number | undefined) ?? 0) + 1,
  });
  if (error) return fail(friendlyDbError(error));
  revalidatePath(path(workspaceId, projectId), "layout");
  return { ok: true, data: undefined, message: "Milestone ditambahkan" };
}

export async function updateMilestoneAction(workspaceId: string, projectId: string, milestoneId: string, input: unknown): Promise<ActionResult> {
  if (!uuid.safeParse(milestoneId).success) return fail("Milestone tidak valid");
  const parsed = milestoneSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_milestones")
    .update({ title: parsed.data.title, description: parsed.data.description, due_date: parsed.data.dueDate, status: parsed.data.status })
    .eq("id", milestoneId)
    .select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik dan admin yang bisa mengubah milestone.");
  revalidatePath(path(workspaceId, projectId), "layout");
  return { ok: true, data: undefined, message: "Milestone diperbarui" };
}

export async function setMilestoneStatusAction(workspaceId: string, projectId: string, milestoneId: string, status: MilestoneStatus): Promise<ActionResult> {
  if (!uuid.safeParse(milestoneId).success || !MILESTONE_STATUS_KEYS.includes(status)) return fail("Permintaan tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_milestones").update({ status }).eq("id", milestoneId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik dan admin yang bisa memperbarui milestone.");
  revalidatePath(path(workspaceId, projectId), "layout");
  return { ok: true, data: undefined };
}

/** Persist a new order: ids in their new sequence. */
export async function reorderMilestonesAction(workspaceId: string, projectId: string, orderedIds: string[]): Promise<ActionResult> {
  if (!orderedIds.every((id) => uuid.safeParse(id).success) || orderedIds.length > 200) return fail("Permintaan tidak valid");
  const supabase = await createClient();
  for (const [i, id] of orderedIds.entries()) {
    const { data, error } = await supabase
      .from("project_milestones")
      .update({ position: i + 1 })
      .eq("id", id)
      .eq("project_id", projectId)
      .select("id");
    if (error) return fail(friendlyDbError(error));
    if (!data?.length) return fail("Hanya pemilik dan admin yang bisa mengurutkan milestone.");
  }
  revalidatePath(path(workspaceId, projectId), "layout");
  return { ok: true, data: undefined };
}

export async function deleteMilestoneAction(workspaceId: string, projectId: string, milestoneId: string): Promise<ActionResult> {
  if (!uuid.safeParse(milestoneId).success) return fail("Milestone tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_milestones").delete().eq("id", milestoneId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik dan admin yang bisa menghapus milestone.");
  revalidatePath(path(workspaceId, projectId), "layout");
  return { ok: true, data: undefined, message: "Milestone dihapus" };
}
