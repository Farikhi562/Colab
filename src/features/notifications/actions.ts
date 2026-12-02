"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { fail, friendlyDbError } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";
import { uuid } from "@/lib/validation";

export async function markNotificationReadAction(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return fail("Notifikasi tidak valid");
  const supabase = await createClient();
  // RLS restricts this to the caller's own notifications.
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null);
  if (error) return fail(friendlyDbError(error));
  return { ok: true, data: undefined };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult<{ count: number }>> {
  const { userId } = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", userId)
    .is("read_at", null)
    .select("id");
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return { ok: true, data: { count: data?.length ?? 0 } };
}
