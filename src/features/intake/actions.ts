"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withAiCredit } from "@/features/credits/credits";
import { takeAiSlot } from "@/features/mission-control/quota";
import { askAI, isAiConfigured } from "@/lib/ai/router";
import { getUserId } from "@/lib/auth";
import { fromDateTimeLocal, todayISO } from "@/lib/dates";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import { STORAGE_BUCKET, safeFileName } from "@/lib/files";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { projectPlanSchema, projectSchema, uuid } from "@/lib/validation";
import { countPdfPages, looksLike } from "./pdf";
import {
  INTAKE_SCHEMA, INTAKE_SYSTEM, MAX_ATTACHMENTS, MAX_DESCRIPTION, MAX_PDF_PAGES, MAX_TOTAL_BYTES,
  intakeMime, readDraft, validateIntakeFile, type Draft,
} from "./schema";

const NOT_ALLOWED = "Hanya pemilik dan admin yang bisa membuat proyek.";

async function managerContext(workspaceId: string) {
  if (!uuid.safeParse(workspaceId).success) return null;
  const userId = await getUserId();
  if (!userId) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("workspace_members").select("role").eq("workspace_id", workspaceId).eq("user_id", userId).maybeSingle();
  if (data?.role !== "owner" && data?.role !== "admin") return null;
  return { supabase, userId, prefix: `${workspaceId}/intake/${userId}/` };
}

/** A signed upload URL into the caller's private staging folder. */
export async function prepareIntakeUploadAction(
  workspaceId: string, fileName: string, size: number,
): Promise<ActionResult<{ path: string; signedUrl: string; contentType: string }>> {
  if (typeof fileName !== "string" || fileName.length > 200 || typeof size !== "number") return fail("File tidak valid");
  const problem = validateIntakeFile(fileName, size);
  if (problem) return fail(problem);
  const ctx = await managerContext(workspaceId);
  if (!ctx) return fail(NOT_ALLOWED);
  const path = `${ctx.prefix}${randomUUID()}/${safeFileName(fileName)}`;
  const { data, error } = await ctx.supabase.storage.from(STORAGE_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return fail("Unggahan gagal dimulai. Kalau penyimpanan ruang kerja penuh, hapus file yang tidak dipakai dulu.");
  return { ok: true, data: { path, signedUrl: data.signedUrl, contentType: intakeMime(fileName) } };
}

const analyzeSchema = z.object({
  requestKey: uuid,
  description: z.string().trim().max(MAX_DESCRIPTION, `Maksimal ${MAX_DESCRIPTION} karakter`),
  files: z.array(z.object({ path: z.string().min(10).max(400), name: z.string().min(1).max(200) })).max(MAX_ATTACHMENTS, `Maksimal ${MAX_ATTACHMENTS} file`),
});

/** One analysis = one AI credit, however many inputs. Creates nothing. */
export async function analyzeCompetitionAction(workspaceId: string, input: unknown): Promise<ActionResult<Draft>> {
  const parsed = analyzeSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { requestKey, description, files } = parsed.data;
  const ctx = await managerContext(workspaceId);
  if (!ctx) return fail(NOT_ALLOWED);
  if (files.some((f) => !f.path.startsWith(ctx.prefix) || f.path.includes(".."))) return fail("Lokasi file tidak valid");
  if (!files.length && description.length < 15) return fail("Ceritakan lombanya sedikit lebih lengkap, atau unggah flyer/guidebook.");
  // Files need a provider that can read them.
  if (!isAiConfigured(files.length > 0)) return fail("AI belum diaktifkan di server.");
  const limited = takeAiSlot(ctx.userId);
  if (limited) return fail(limited);

  const bucket = ctx.supabase.storage.from(STORAGE_BUCKET);
  try {
    const parts: object[] = [];
    let total = 0;
    for (const f of files) {
      const { data, error } = await bucket.download(f.path);
      if (error || !data) return fail(`File “${f.name}” tidak terbaca. Unggah ulang ya.`);
      const bytes = Buffer.from(await data.arrayBuffer());
      const mime = intakeMime(f.path);
      const problem = validateIntakeFile(f.path, bytes.length);
      if (problem || !looksLike(bytes, mime)) return fail(`“${f.name}”: ${problem ?? "isi file tidak sesuai jenisnya."}`);
      total += bytes.length;
      if (total > MAX_TOTAL_BYTES) return fail("Total ukuran file maksimal 40 MB per analisis.");
      const isPdf = mime === "application/pdf";
      if (isPdf && countPdfPages(bytes) > MAX_PDF_PAGES) {
        return fail(`“${f.name}” lebih dari ${MAX_PDF_PAGES} halaman. Unggah halaman pentingnya saja, foto halamannya, atau ceritakan lewat teks.`);
      }
      parts.push({ type: isPdf ? "document" : "image", data: bytes.toString("base64"), mime_type: mime });
    }

    const prompt = [
      `Today: ${todayISO()}`,
      `Attached files: ${files.map((f, i) => `F${i + 1} = ${JSON.stringify(f.name)}`).join(", ") || "none"}`,
      `User description (U): ${JSON.stringify(description || "")}`,
    ].join("\n");

    const result = await withAiCredit<Draft>(ctx.supabase, workspaceId, requestKey, async () => {
      const answer = await askAI({
        input: parts.length ? [{ type: "text", text: prompt }, ...parts] : prompt,
        system: INTAKE_SYSTEM, schema: INTAKE_SCHEMA, prefer: "gemini", maxTokens: 8000,
        // Stays inside the page's 120 second limit and the 2 minute credit reservation, with room for a text-only fallback.
        timeoutMs: parts.length ? 105_000 : 30_000, deadlineMs: 105_000,
        accept: (text) => readDraft(text, files.map((f) => f.name), Boolean(description)) !== null,
      });
      if (!answer.ok) {
        return { ok: false, error: files.length ? `${answer.error} Kalau file tidak bisa diproses, unggah halaman pentingnya sebagai gambar atau tulis deskripsinya.` : answer.error };
      }
      const draft = readDraft(answer.text, files.map((f) => f.name), Boolean(description));
      if (!draft) return { ok: false, error: "AI belum menemukan informasi lomba. Coba file yang lebih jelas atau tambahkan deskripsi. Kreditmu tidak terpotong." };
      return { ok: true, data: draft };
    });
    return result.ok ? { ok: true, data: result.data } : fail(result.error);
  } finally {
    // Staging copies are only for this request; originals are attached after the project exists.
    if (files.length) await bucket.remove(files.map((f) => f.path));
  }
}

/** Creates the project once per draft: repeating the same key returns the same project. */
export async function createFromIntakeAction(
  workspaceId: string, intakeKey: string, input: unknown, info: string, planInput: unknown,
): Promise<ActionResult<{ id: string }>> {
  if (!uuid.safeParse(workspaceId).success || !uuid.safeParse(intakeKey).success) return fail("Permintaan tidak valid");
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const plan = projectPlanSchema.safeParse(planInput);
  if (!plan.success) return zodFail(plan.error);
  if (typeof info !== "string" || info.length > 8000) return fail("Info lomba terlalu panjang");
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_project_from_intake", {
    _workspace_id: workspaceId,
    _intake_key: intakeKey,
    _project: {
      name: v.name, competition_name: v.competitionName, category: v.category, organizer: v.organizer,
      description: v.description, icon: v.icon, color: v.color, status: v.status,
      registration_deadline: fromDateTimeLocal(v.registrationDeadline),
      submission_deadline: fromDateTimeLocal(v.submissionDeadline),
    },
    _info: info,
    _milestones: plan.data.milestones.map((m) => ({ title: m.title, due_date: m.dueDate })),
    _deliverables: plan.data.deliverables.map((d) => ({ title: d.title, due_at: d.dueDate ? fromDateTimeLocal(`${d.dueDate}T23:59`) : null })),
    _tasks: plan.data.tasks.map((t) => ({ title: t.title, priority: t.priority, due_date: t.dueDate })),
  });
  if (error || !data) return fail(error?.code === "42501" || error?.message.includes("row-level") ? NOT_ALLOWED : friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: { id: data as string } };
}
