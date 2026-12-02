"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fromDateTimeLocal } from "@/lib/dates";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import { DELIVERABLE_COLUMNS } from "@/lib/resource-columns";
import { DELIVERABLE_STATUS_KEYS } from "@/lib/constants";
import type { ActionResult, Deliverable, DeliverableStatus } from "@/lib/types";
import { deliverableSchema, reviewerNotesSchema, uuid } from "@/lib/validation";

function revalidate(d: { workspace_id: string; project_id: string }) {
  revalidatePath(`/w/${d.workspace_id}/projects/${d.project_id}`, "layout");
  revalidatePath(`/w/${d.workspace_id}/calendar`);
}

export async function createDeliverableAction(projectId: string, input: unknown): Promise<ActionResult<Deliverable>> {
  if (!uuid.safeParse(projectId).success) return fail("Proyek tidak valid");
  const parsed = deliverableSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("project_deliverables")
    .select("position")
    .eq("project_id", projectId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("project_deliverables")
    .insert({
      project_id: projectId,
      title: v.title,
      description: v.description,
      assignee_id: v.assigneeId,
      due_at: fromDateTimeLocal(v.dueAt),
      status: v.status === "approved" ? "not_started" : v.status,
      position: ((last?.position as number | undefined) ?? 0) + 1,
    })
    .select(DELIVERABLE_COLUMNS)
    .single();
  if (error || !data) return fail(friendlyDbError(error));
  revalidate(data as Deliverable);
  return { ok: true, data: data as Deliverable, message: "Deliverable ditambahkan" };
}

export async function updateDeliverableAction(id: string, input: unknown): Promise<ActionResult<Deliverable>> {
  if (!uuid.safeParse(id).success) return fail("Deliverable tidak valid");
  const parsed = deliverableSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_deliverables")
    .update({ title: v.title, description: v.description, assignee_id: v.assigneeId, due_at: fromDateTimeLocal(v.dueAt) })
    .eq("id", id)
    .select(DELIVERABLE_COLUMNS);
  if (error) return fail(friendlyDbError(error));
  const row = data?.[0] as Deliverable | undefined;
  if (!row) return fail("Hanya admin, pembuat, atau penanggung jawab yang bisa mengubah deliverable ini.");
  revalidate(row);
  return { ok: true, data: row, message: "Tersimpan" };
}

/** Status changes except "submitted", which needs confirmSubmissionAction. */
export async function setDeliverableStatusAction(id: string, status: DeliverableStatus): Promise<ActionResult<Deliverable>> {
  if (!uuid.safeParse(id).success || !DELIVERABLE_STATUS_KEYS.includes(status) || status === "submitted") return fail("Permintaan tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_deliverables").update({ status }).eq("id", id).select(DELIVERABLE_COLUMNS);
  if (error) return fail(friendlyDbError(error));
  const row = data?.[0] as Deliverable | undefined;
  if (!row) return fail("Hanya admin, pembuat, atau penanggung jawab yang bisa mengubah deliverable ini.");
  revalidate(row);
  return { ok: true, data: row };
}

/** Explicit confirmation that the team actually submitted it to the organizer. */
export async function confirmSubmissionAction(id: string): Promise<ActionResult<Deliverable>> {
  if (!uuid.safeParse(id).success) return fail("Deliverable tidak valid");
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_deliverable_submission", { _deliverable_id: id });
  if (error) return fail(friendlyDbError(error));
  const { data } = await supabase.from("project_deliverables").select(DELIVERABLE_COLUMNS).eq("id", id).single();
  revalidate(data as Deliverable);
  return { ok: true, data: data as Deliverable, message: "Pengumpulan dikonfirmasi 🎉" };
}

export async function saveReviewerNotesAction(id: string, input: unknown): Promise<ActionResult<Deliverable>> {
  if (!uuid.safeParse(id).success) return fail("Deliverable tidak valid");
  const parsed = reviewerNotesSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_deliverables").update({ reviewer_notes: parsed.data.notes }).eq("id", id).select(DELIVERABLE_COLUMNS);
  if (error) return fail(friendlyDbError(error));
  const row = data?.[0] as Deliverable | undefined;
  if (!row) return fail("Hanya pemilik dan admin yang bisa menulis catatan peninjau.");
  revalidate(row);
  return { ok: true, data: row, message: "Catatan peninjau tersimpan" };
}

export async function deleteDeliverableAction(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Deliverable tidak valid");
  const supabase = await createClient();
  // Collect attached files first so their stored objects can be removed too.
  const { data: files } = await supabase.from("project_resources").select("storage_path").eq("deliverable_id", id).not("storage_path", "is", null);
  const { data, error } = await supabase.from("project_deliverables").delete().eq("id", id).select("workspace_id, project_id");
  if (error) return fail(friendlyDbError(error));
  const row = data?.[0] as { workspace_id: string; project_id: string } | undefined;
  if (!row) return fail("Hanya pemilik, admin, atau pembuat yang bisa menghapus deliverable ini.");
  const paths = (files ?? []).map((f) => f.storage_path as string);
  if (paths.length) await supabase.storage.from("project-files").remove(paths);
  revalidate(row);
  return { ok: true, data: undefined, message: "Deliverable dihapus" };
}
