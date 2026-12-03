"use server";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { listProjectResources } from "@/lib/data/resources";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { getWorkspacePlan, withAiCredit } from "@/features/credits/credits";
import { contextLimits } from "@/features/mission-control/facts";
import { askAI, isAiConfigured, modelsKey } from "@/lib/ai/router";
import { createTtlCache } from "@/features/mission-control/limits";
import { loadProjectData } from "@/features/mission-control/load";
import { takeAiSlot } from "@/features/mission-control/quota";
import { buildPersonalContext, buildProjectContext } from "./context";
import { loadPersonalData } from "./load";
import { companionPrompt, COMPANION_SYSTEM } from "./prompt";
import {
  aiPreferencesSchema, companionInputSchema, COMPANION_SCHEMA, readPreferences, resolveReply, type CompanionReply,
} from "./shared";

const cache = createTtlCache<CompanionReply>(5 * 60 * 1000);
const NO_ACCESS = "Data tidak ditemukan atau kamu tidak punya akses.";

/** Read-only: one model call, no writes. */
export async function askCompanionAction(
  workspaceId: string,
  input: unknown,
): Promise<ActionResult<CompanionReply & { cached: boolean }>> {
  const { userId, profile } = await requireUser();
  if (!uuid.safeParse(workspaceId).success) return fail(NO_ACCESS);
  const parsed = companionInputSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { intent, tone, projectId, message, history } = parsed.data;
  if (!isAiConfigured()) return fail("AI belum diaktifkan di server.");

  const preferences = readPreferences(profile.preferences?.ai);
  let built;
  try {
    if (projectId) {
      const limits = contextLimits((await getWorkspacePlan(await createClient(), workspaceId)).plan);
      const data = await loadProjectData(workspaceId, projectId, limits);
      if (!data) return fail(NO_ACCESS);
      const resources = await listProjectResources(projectId);
      built = buildProjectContext(intent, userId, profile.full_name, preferences, data, resources.filter((r) => r.workspace_id === workspaceId), new Date(), limits);
    } else {
      const data = await loadPersonalData(workspaceId, userId);
      if (!data) return fail(NO_ACCESS);
      built = buildPersonalContext(intent, userId, profile.full_name, preferences, data);
    }
  } catch {
    return fail("Gagal membaca datamu. Coba lagi ya.");
  }

  const prompt = companionPrompt(built.context, intent, tone, history, message);
  const key = createHash("sha256").update(JSON.stringify([userId, workspaceId, projectId, modelsKey(), prompt])).digest("hex");
  const hit = cache.get(key);
  if (hit) return { ok: true, data: { ...hit, cached: true } };

  const limited = takeAiSlot(userId);
  if (limited) return fail(limited);

  const result = await withAiCredit<CompanionReply>(await createClient(), workspaceId, parsed.data.requestId ?? randomUUID(), async () => {
    const response = await askAI({
      input: prompt, system: COMPANION_SYSTEM, schema: COMPANION_SCHEMA, prefer: "groq",
      accept: (text) => resolveReply(text, built.targets, built.today) !== null,
    });
    if (!response.ok) return response;
    const reply = resolveReply(response.text, built.targets, built.today);
    return reply ? { ok: true, data: reply } : { ok: false, error: "Format jawaban AI tidak terbaca. Coba lagi ya." };
  });
  if (!result.ok) return fail(result.error);
  cache.set(key, result.data);
  return { ok: true, data: { ...result.data, cached: false } };
}

/** Preferences live in the user's private account row and are fully editable. */
export async function saveAiPreferencesAction(input: unknown): Promise<ActionResult> {
  const { userId } = await requireUser();
  const parsed = aiPreferencesSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const current = await supabase.from("account_preferences").select("preferences").eq("user_id", userId).maybeSingle();
  if (current.error || !current.data) return fail("Preferensi belum bisa disimpan.");
  const { data, error } = await supabase
    .from("account_preferences")
    .update({ preferences: { ...(current.data.preferences as object), ai: parsed.data } })
    .eq("user_id", userId)
    .select("user_id");
  if (error || !data?.length) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "Preferensi AI tersimpan." };
}
