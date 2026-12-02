import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/** Current authenticated user id (JWT verified), or null. Cached per request. */
export const getUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
});

export const getProfile = cache(async (): Promise<Profile | null> => {
  const userId = await getUserId();
  if (!userId) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, avatar_url, created_at")
    .eq("id", userId)
    .maybeSingle();
  if (!data) return null;
  const { data: settings } = await supabase.from("account_preferences").select("preferences").eq("user_id", userId).maybeSingle();
  return { ...data, preferences: settings?.preferences } as Profile;
});

/** Use in server components/actions that require a signed-in user. */
export async function requireUser(): Promise<{ userId: string; profile: Profile }> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  return { userId: profile.id, profile };
}
