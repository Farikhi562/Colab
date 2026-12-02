"use client";

import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

/**
 * Subscribe to a realtime channel only after the user's access token has been
 * handed to the realtime socket. Without this, a channel that subscribes on
 * first render can join with the anonymous key, and RLS then silently filters
 * out every postgres_changes event.
 *
 * Returns a cleanup function that is safe to call before the async setup ends.
 */
export function subscribeAuthed(
  supabase: SupabaseClient,
  name: string,
  configure: (channel: RealtimeChannel) => RealtimeChannel,
  onStatus?: (status: string) => void,
): () => void {
  let channel: RealtimeChannel | null = null;
  let cancelled = false;
  void (async () => {
    const { data } = await supabase.auth.getSession();
    if (cancelled) return;
    if (data.session?.access_token) await supabase.realtime.setAuth(data.session.access_token);
    if (cancelled) return;
    channel = configure(supabase.channel(name)).subscribe((status) => onStatus?.(status));
  })();
  return () => {
    cancelled = true;
    if (channel) void supabase.removeChannel(channel);
  };
}
