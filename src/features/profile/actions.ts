"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";
import { profileSchema } from "@/lib/validation";
import { z } from "zod";

const accountPreferencesSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  notifications: z.object({
    taskAssignments: z.boolean(), taskMentions: z.boolean(), messageMentions: z.boolean(), taskComments: z.boolean(),
    projectActivity: z.boolean(), deadlineReminders: z.boolean(), milestoneReminders: z.boolean(),
  }).strict(),
}).strict();

export async function updateAccountPreferencesAction(input: unknown): Promise<ActionResult> {
  const { userId } = await requireUser();
  // AI preferences are edited on the AI Companion page: ignore them here and keep what is stored.
  const { ai: _ignored, ...general } = (input ?? {}) as Record<string, unknown>;
  const parsed = accountPreferencesSchema.safeParse(general);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const current = await supabase.from("account_preferences").select("preferences").eq("user_id", userId).maybeSingle();
  if (current.error) return fail(friendlyDbError(current.error));
  const ai = (current.data?.preferences as { ai?: unknown } | undefined)?.ai;
  const { error } = await supabase
    .from("account_preferences")
    .update({ preferences: ai ? { ...parsed.data, ai } : parsed.data })
    .eq("user_id", userId);
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "Preferensi tersimpan." };
}

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  const { userId } = await requireUser();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  // Only accept avatar URLs from our own Supabase Storage bucket.
  if (parsed.data.avatarUrl && !parsed.data.avatarUrl.startsWith(`${env.supabaseUrl}/storage/v1/object/public/avatars/${userId}/`)) {
    return fail("Please upload your avatar using the upload button.");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, avatar_url: parsed.data.avatarUrl })
    .eq("id", userId);
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return { ok: true, data: undefined, message: "Profile saved" };
}
