import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Channel } from "@/lib/types";

export const CHANNEL_COLUMNS = "id, workspace_id, project_id, name, description, is_default, created_by, last_message_at, created_at";

export const listChannels = cache(async (workspaceId: string): Promise<Channel[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("channels")
    .select(CHANNEL_COLUMNS)
    .eq("workspace_id", workspaceId)
    .order("is_default", { ascending: false })
    .order("name", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Channel[];
});

export async function getChannelOr404(workspaceId: string, channelId: string): Promise<Channel> {
  if (!/^[0-9a-f-]{36}$/i.test(channelId)) notFound();
  const channels = await listChannels(workspaceId);
  const c = channels.find((x) => x.id === channelId);
  if (!c) notFound();
  return c;
}

export async function getProjectChannel(workspaceId: string, projectId: string): Promise<Channel | null> {
  const channels = await listChannels(workspaceId);
  return channels.find((c) => c.project_id === projectId) ?? null;
}
