// Message queries shared by server components and the browser client.
// All queries run with the caller's session, so RLS scopes everything.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChatMessage, MessageRow } from "./types";

export const MESSAGE_COLUMNS = "id, channel_id, workspace_id, sender_id, body, reply_to_id, edited_at, deleted_at, created_at";
export const PAGE_SIZE = 40;

/** Attach mentions, reply previews and converted tasks to raw message rows. */
export async function hydrateMessages(supabase: SupabaseClient, rows: MessageRow[]): Promise<ChatMessage[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const replyIds = [...new Set(rows.map((r) => r.reply_to_id).filter((x): x is string => Boolean(x)))];
  const [mentions, replies, tasks] = await Promise.all([
    supabase.from("message_mentions").select("message_id, mentioned_user_id").in("message_id", ids),
    replyIds.length
      ? supabase.from("messages").select("id, sender_id, body, deleted_at").in("id", replyIds)
      : Promise.resolve({ data: [] as { id: string; sender_id: string | null; body: string; deleted_at: string | null }[] }),
    supabase.from("tasks").select("id, title, project_id, status, source_message_id").in("source_message_id", ids),
  ]);
  const mentionMap = new Map<string, string[]>();
  for (const m of (mentions.data ?? []) as { message_id: string; mentioned_user_id: string }[]) {
    mentionMap.set(m.message_id, [...(mentionMap.get(m.message_id) ?? []), m.mentioned_user_id]);
  }
  const replyMap = new Map(
    ((replies.data ?? []) as { id: string; sender_id: string | null; body: string; deleted_at: string | null }[]).map((r) => [r.id, r]),
  );
  const taskMap = new Map<string, ChatMessage["tasks"]>();
  for (const t of (tasks.data ?? []) as (ChatMessage["tasks"][number] & { source_message_id: string })[]) {
    taskMap.set(t.source_message_id, [...(taskMap.get(t.source_message_id) ?? []), { id: t.id, title: t.title, project_id: t.project_id, status: t.status }]);
  }
  return rows.map((r) => {
    const rep = r.reply_to_id ? replyMap.get(r.reply_to_id) : undefined;
    return {
      ...r,
      mentions: mentionMap.get(r.id) ?? [],
      reply: r.reply_to_id
        ? { id: r.reply_to_id, sender_id: rep?.sender_id ?? null, body: rep?.body ?? "", deleted: !rep || Boolean(rep.deleted_at) }
        : null,
      tasks: taskMap.get(r.id) ?? [],
    };
  });
}

/** Newest page (or the page before `before`), returned oldest → newest. */
export async function fetchMessages(supabase: SupabaseClient, channelId: string, opts: { before?: string; limit?: number } = {}) {
  const limit = opts.limit ?? PAGE_SIZE;
  let q = supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("channel_id", channelId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (opts.before) q = q.lt("created_at", opts.before);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as MessageRow[];
  const hasOlder = rows.length > limit;
  const page = rows.slice(0, limit).reverse();
  return { messages: await hydrateMessages(supabase, page), hasOlder };
}

/** Messages after a point in time (for catching up / "jump to latest"). */
export async function fetchMessagesAfter(supabase: SupabaseClient, channelId: string, after: string, limit = PAGE_SIZE) {
  const { data, error } = await supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("channel_id", channelId)
    .gt("created_at", after)
    .order("created_at", { ascending: true })
    .limit(limit + 1);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as MessageRow[];
  return { messages: await hydrateMessages(supabase, rows.slice(0, limit)), hasNewer: rows.length > limit };
}

/** A window of messages around an anchor message (used by search & reply jumps). */
export async function fetchAround(supabase: SupabaseClient, channelId: string, messageId: string) {
  const { data: anchor } = await supabase.from("messages").select(MESSAGE_COLUMNS).eq("id", messageId).eq("channel_id", channelId).maybeSingle();
  if (!anchor) return null;
  const a = anchor as MessageRow;
  const [older, newer] = await Promise.all([
    fetchMessages(supabase, channelId, { before: a.created_at, limit: 20 }),
    fetchMessagesAfter(supabase, channelId, a.created_at, 20),
  ]);
  const [hydratedAnchor] = await hydrateMessages(supabase, [a]);
  return {
    messages: [...older.messages, hydratedAnchor!, ...newer.messages.filter((m) => m.id !== a.id)],
    hasOlder: older.hasOlder,
    hasNewer: newer.hasNewer,
  };
}

export async function fetchMessageById(supabase: SupabaseClient, id: string): Promise<ChatMessage | null> {
  const { data } = await supabase.from("messages").select(MESSAGE_COLUMNS).eq("id", id).maybeSingle();
  if (!data) return null;
  const [m] = await hydrateMessages(supabase, [data as MessageRow]);
  return m ?? null;
}
