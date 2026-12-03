"use server";

import { createHash, randomUUID } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { fail, zodFail } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { getWorkspacePlan, withAiCredit } from "@/features/credits/credits";
import { createTaskAction } from "@/features/tasks/actions";
import { buildContext, contextLimits } from "./facts";
import { askAI, isAiConfigured, modelsKey } from "@/lib/ai/router";
import { createTtlCache } from "./limits";
import { loadProjectData } from "./load";
import { takeAiSlot } from "./quota";
import { approvalProblem, approvalSchema, askSchema, resolveAnalysis, MISSION_CONTROL_SYSTEM, RESPONSE_SCHEMA, type Analysis } from "./schema";

const cache = createTtlCache<Analysis>(5 * 60 * 1000);
const NO_ACCESS = "Proyek tidak ditemukan atau kamu tidak punya akses.";

/** Read-only: answers a question about one project. Never writes project data. */
export async function analyzeProjectAction(
  workspaceId: string,
  projectId: string,
  input: unknown,
): Promise<ActionResult<{ analysis: Analysis; cached: boolean }>> {
  const { userId } = await requireUser();
  if (!uuid.safeParse(workspaceId).success || !uuid.safeParse(projectId).success) return fail(NO_ACCESS);
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  let data;
  const limits = contextLimits((await getWorkspacePlan(await createClient(), workspaceId)).plan);
  try {
    data = await loadProjectData(workspaceId, projectId, limits);
  } catch {
    return fail("Gagal membaca data proyek. Coba lagi ya.");
  }
  if (!data) return fail(NO_ACCESS);
  if (!isAiConfigured()) return fail("AI belum diaktifkan di server.");

  const { context, refs, today } = buildContext(data, new Date(), limits);
  const { question, history } = parsed.data;
  const prompt = [
    `DATA (JSON):\n${JSON.stringify(context)}`,
    history.length ? `PREVIOUS TURNS (use only if relevant):\n${JSON.stringify(history)}` : "",
    `QUESTION FROM ${data.members.find((m) => m.id === userId)?.name ?? "a team member"}:\n${question}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  // Key covers user, project, question and the exact data, so edits invalidate it.
  const key = createHash("sha256").update(JSON.stringify([userId, projectId, modelsKey(), prompt])).digest("hex");
  const hit = cache.get(key);
  if (hit) return { ok: true, data: { analysis: hit, cached: true } };

  const limited = takeAiSlot(userId);
  if (limited) return fail(limited);

  // One workspace credit, kept only if a usable answer comes back.
  const result = await withAiCredit<Analysis>(await createClient(), workspaceId, parsed.data.requestId ?? randomUUID(), async () => {
    const response = await askAI({
      input: prompt, system: MISSION_CONTROL_SYSTEM, schema: RESPONSE_SCHEMA, prefer: "groq",
      accept: (text) => resolveAnalysis(text, refs, today) !== null,
    });
    if (!response.ok) return response;
    const analysis = resolveAnalysis(response.text, refs, today);
    return analysis ? { ok: true, data: analysis } : { ok: false, error: "Format jawaban AI tidak terbaca. Coba lagi ya." };
  });
  if (!result.ok) return fail(result.error);
  cache.set(key, result.data);
  return { ok: true, data: { analysis: result.data, cached: false } };
}

/** Creates only the drafts the user approved, after re-checking everything on the server. */
export async function createApprovedTasksAction(
  workspaceId: string,
  projectId: string,
  input: unknown,
): Promise<ActionResult<{ created: string[]; failed: string | null }>> {
  await requireUser();
  if (!uuid.safeParse(workspaceId).success || !uuid.safeParse(projectId).success) return fail(NO_ACCESS);
  const parsed = approvalSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  let data;
  try {
    data = await loadProjectData(workspaceId, projectId);
  } catch {
    return fail("Gagal memeriksa data proyek. Coba lagi ya.");
  }
  if (!data) return fail(NO_ACCESS);
  const problem = approvalProblem(parsed.data, new Set(data.members.map((m) => m.id)), todayISO());
  if (problem) return fail(problem);

  const created: string[] = [];
  for (const task of parsed.data) {
    // Same path as manual task creation, including its validation and RLS.
    const res = await createTaskAction(workspaceId, projectId, {
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: "todo",
      assigneeId: task.assigneeId,
      dueDate: task.dueDate,
    });
    if (!res.ok) return { ok: true, data: { created, failed: `"${task.title}": ${res.error}` } };
    created.push(task.key);
  }
  return { ok: true, data: { created, failed: null } };
}
