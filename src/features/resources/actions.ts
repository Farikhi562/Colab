"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getWorkspacePlan } from "@/features/credits/credits";
import { planOf } from "@/lib/plans";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import { STORAGE_BUCKET, hostOf, mimeFor, safeFileName, validateFile } from "@/lib/files";
import { RESOURCE_COLUMNS } from "@/lib/resource-columns";
import type { ActionResult, Resource } from "@/lib/types";
import { addLinkSchema, prepareUploadSchema, registerFileSchema, resourceEditSchema, uuid } from "@/lib/validation";

function revalidateProject(r: { workspace_id: string; project_id: string }) {
  revalidatePath(`/w/${r.workspace_id}/projects/${r.project_id}`, "layout");
}

/**
 * Step 1 of an upload: validate on the server and issue a short-lived signed
 * upload URL for a path inside this project's private folder. The browser then
 * uploads directly to Storage (with progress) and calls registerFileAction.
 */
export async function prepareUploadAction(input: unknown): Promise<ActionResult<{ path: string; signedUrl: string; contentType: string }>> {
  const parsed = prepareUploadSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { projectId, fileName, size, mimeType } = parsed.data;
  const problem = validateFile(fileName, size, mimeType);
  if (problem) return fail(problem);

  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, workspace_id").eq("id", projectId).maybeSingle();
  if (!project) return fail("Proyek tidak ditemukan, atau kamu tidak punya akses.");

  // Friendly early check; the database enforces the same limit when the file is registered.
  const current = await getWorkspacePlan(supabase, project.workspace_id);
  const plan = planOf(current.plan);
  if (current.storageBytes + size > plan.limits.storageMb * 1024 * 1024) {
    return fail(`Batas penyimpanan paket ${plan.name} tercapai. Hapus file yang tidak dipakai; paket berbayar segera hadir.`);
  }

  const path = `${project.workspace_id}/${project.id}/${randomUUID()}/${safeFileName(fileName)}`;
  const { data, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    return fail(/bucket/i.test(error?.message ?? "") ? "Penyimpanan file belum disiapkan. Lihat SUPABASE_SETUP.md → Storage." : "Unggahan gagal dimulai. Coba lagi ya.");
  }
  return { ok: true, data: { path, signedUrl: data.signedUrl, contentType: mimeFor(fileName) } };
}

/** Step 2: register the uploaded object. The database verifies it exists, is ours, and its real size/type. */
export async function registerFileAction(input: unknown): Promise<ActionResult<Resource>> {
  const parsed = registerFileSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  if (validateFile(v.fileName, 1)) return fail("Jenis file ini tidak diizinkan.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_resources")
    .insert({
      project_id: v.projectId,
      task_id: v.taskId,
      deliverable_id: v.deliverableId,
      kind: "file",
      category: v.category,
      title: v.title,
      description: v.description,
      file_name: v.fileName,
      storage_path: v.path,
      mime_type: mimeFor(v.fileName),
      size_bytes: 0, // replaced by the database with the size Storage recorded
    })
    .select(RESOURCE_COLUMNS)
    .single();
  if (error || !data) {
    // Don't leave an orphaned object behind if registration is rejected.
    await supabase.storage.from(STORAGE_BUCKET).remove([v.path]);
    return fail(friendlyDbError(error));
  }
  revalidateProject(data as Resource);
  return { ok: true, data: data as Resource, message: "File diunggah" };
}

/** Remove an object the caller uploaded but did not register (cancelled/failed upload). */
export async function discardUploadAction(path: string): Promise<ActionResult> {
  if (typeof path !== "string" || path.length > 400) return fail("Lokasi file tidak valid");
  const supabase = await createClient();
  const { count } = await supabase.from("project_resources").select("id", { count: "exact", head: true }).eq("storage_path", path);
  if (count) return fail("File sedang dipakai");
  await supabase.storage.from(STORAGE_BUCKET).remove([path]);
  return { ok: true, data: undefined };
}

export async function addLinkAction(input: unknown): Promise<ActionResult<Resource>> {
  const parsed = addLinkSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_resources")
    .insert({
      project_id: v.projectId,
      task_id: v.taskId,
      deliverable_id: v.deliverableId,
      kind: "link",
      category: v.category,
      title: (v.title || hostOf(v.url)).slice(0, 160),
      description: v.description,
      external_url: new URL(v.url).toString(),
    })
    .select(RESOURCE_COLUMNS)
    .single();
  if (error || !data) return fail(friendlyDbError(error));
  revalidateProject(data as Resource);
  return { ok: true, data: data as Resource, message: "Tautan tersimpan" };
}

export async function updateResourceAction(id: string, input: unknown): Promise<ActionResult<Resource>> {
  if (!uuid.safeParse(id).success) return fail("File tidak valid");
  const parsed = resourceEditSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_resources")
    .update({ title: parsed.data.title, description: parsed.data.description, category: parsed.data.category })
    .eq("id", id)
    .select(RESOURCE_COLUMNS);
  if (error) return fail(friendlyDbError(error));
  const row = data?.[0] as Resource | undefined;
  if (!row) return fail("Hanya pengunggah atau pemilik/admin yang bisa mengubah ini.");
  revalidateProject(row);
  return { ok: true, data: row, message: "Tersimpan" };
}

export async function deleteResourceAction(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("File tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.from("project_resources").delete().eq("id", id).select("id, workspace_id, project_id, storage_path");
  if (error) return fail(friendlyDbError(error));
  const row = data?.[0] as { workspace_id: string; project_id: string; storage_path: string | null } | undefined;
  if (!row) return fail("Hanya pengunggah atau pemilik/admin yang bisa menghapus ini.");
  if (row.storage_path) {
    const { error: rmError } = await supabase.storage.from(STORAGE_BUCKET).remove([row.storage_path]);
    if (rmError) console.error("[resources] failed to remove object", row.storage_path, rmError.message);
  }
  revalidateProject(row);
  return { ok: true, data: undefined, message: "Dihapus" };
}

/** Short-lived signed URL for an authorised preview or download. */
export async function getFileUrlAction(id: string, mode: "preview" | "download"): Promise<ActionResult<{ url: string }>> {
  if (!uuid.safeParse(id).success) return fail("File tidak valid");
  const supabase = await createClient();
  const { data: r } = await supabase.from("project_resources").select("storage_path, file_name, kind").eq("id", id).maybeSingle();
  if (!r || r.kind !== "file" || !r.storage_path) return fail("File tidak ditemukan, atau kamu tidak punya akses.");
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(r.storage_path, mode === "download" ? 60 : 600, mode === "download" ? { download: r.file_name as string } : undefined);
  if (error || !data) return fail("Tautan aman gagal dibuat. Coba lagi ya.");
  return { ok: true, data: { url: data.signedUrl } };
}
