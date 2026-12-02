"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fetchMessageById } from "@/lib/chat-queries";
import { TASK_COLUMNS } from "@/lib/data/projects";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import type { ActionResult, ChatMessage, MessageSearchResult, Task } from "@/lib/types";
import { channelSchema, editMessageSchema, messageToTaskSchema, searchMessagesSchema, sendMessageSchema, uuid } from "@/lib/validation";

export async function createChannelAction(workspaceId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!uuid.safeParse(workspaceId).success) return fail("Ruang kerja tidak valid");
  const parsed = channelSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("channels")
    .insert({ workspace_id: workspaceId, name: parsed.data.name, description: parsed.data.description })
    .select("id")
    .single();
  if (error?.code === "23505") return fail(`#${parsed.data.name} sudah ada`);
  if (error || !data) return fail(error?.code === "42501" ? "Hanya pemilik dan admin yang bisa membuat kanal." : friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}/chat`, "layout");
  return { ok: true, data: { id: data.id as string }, message: `#${parsed.data.name} dibuat` };
}

export async function updateChannelAction(workspaceId: string, channelId: string, input: unknown): Promise<ActionResult> {
  if (!uuid.safeParse(channelId).success) return fail("Kanal tidak valid");
  const parsed = channelSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("channels")
    .update({ name: parsed.data.name, description: parsed.data.description })
    .eq("id", channelId)
    .select("id");
  if (error?.code === "23505") return fail(`#${parsed.data.name} sudah ada`);
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik dan admin yang bisa mengubah kanal.");
  revalidatePath(`/w/${workspaceId}/chat`, "layout");
  return { ok: true, data: undefined, message: "Kanal diperbarui" };
}

export async function deleteChannelAction(workspaceId: string, channelId: string): Promise<ActionResult> {
  if (!uuid.safeParse(channelId).success) return fail("Kanal tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.from("channels").delete().eq("id", channelId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Kanal ini tidak bisa dihapus (kanal bawaan dan kanal proyek bersifat permanen).");
  revalidatePath(`/w/${workspaceId}/chat`, "layout");
  redirect(`/w/${workspaceId}/chat`);
}

export async function sendMessageAction(input: unknown): Promise<ActionResult<ChatMessage>> {
  const parsed = sendMessageSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_message", {
    _channel_id: parsed.data.channelId,
    _body: parsed.data.body,
    _reply_to_id: parsed.data.replyToId,
    _mention_ids: parsed.data.mentionIds,
  });
  if (error || !data) return fail(friendlyDbError(error));
  const msg = await fetchMessageById(supabase, data as string);
  if (!msg) return fail("Pesan terkirim, tapi gagal dimuat. Muat ulang halaman.");
  return { ok: true, data: msg };
}

export async function editMessageAction(input: unknown): Promise<ActionResult<ChatMessage>> {
  const parsed = editMessageSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("edit_message", {
    _message_id: parsed.data.messageId,
    _body: parsed.data.body,
    _mention_ids: parsed.data.mentionIds,
  });
  if (error) return fail(friendlyDbError(error));
  const msg = await fetchMessageById(supabase, parsed.data.messageId);
  if (!msg) return fail("Pesan tidak ditemukan");
  return { ok: true, data: msg };
}

export async function deleteMessageAction(messageId: string): Promise<ActionResult> {
  if (!uuid.safeParse(messageId).success) return fail("Pesan tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", messageId)
    .is("deleted_at", null)
    .select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Kamu hanya bisa menghapus pesanmu sendiri.");
  return { ok: true, data: undefined };
}

/** Explicit, user-confirmed conversion of a chat message into a task. */
export async function createTaskFromMessageAction(workspaceId: string, input: unknown): Promise<ActionResult<Task>> {
  const parsed = messageToTaskSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();

  // App-level consistency check (the database enforces the same rule).
  const [{ data: msg }, { data: project }] = await Promise.all([
    supabase.from("messages").select("id, workspace_id, deleted_at").eq("id", v.messageId).maybeSingle(),
    supabase.from("projects").select("id, workspace_id, status").eq("id", v.projectId).maybeSingle(),
  ]);
  if (!msg || msg.deleted_at) return fail("Pesan aslinya sudah tidak ada.");
  if (!project) return fail("Proyek tidak ditemukan.");
  if (msg.workspace_id !== workspaceId || project.workspace_id !== workspaceId) return fail("Pesan dan proyek harus berada di ruang kerja ini.");

  const { data: last } = await supabase
    .from("tasks")
    .select("position")
    .eq("project_id", v.projectId)
    .eq("status", v.status)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      project_id: v.projectId,
      title: v.title,
      description: v.description,
      assignee_id: v.assigneeId,
      priority: v.priority,
      status: v.status,
      due_date: v.dueDate,
      source_message_id: v.messageId,
      position: ((last?.position as number | undefined) ?? 0) + 1024,
    })
    .select(TASK_COLUMNS)
    .single();
  if (error || !data) return fail(friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: data as Task, message: "Tugas dibuat dari pesan ✅" };
}

export async function searchMessagesAction(input: unknown): Promise<ActionResult<MessageSearchResult[]>> {
  const parsed = searchMessagesSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  // Escape LIKE wildcards so user input is treated literally.
  const term = parsed.data.query.replace(/[\\%_]/g, (c) => `\\${c}`);
  let q = supabase
    .from("messages")
    .select("id, channel_id, sender_id, body, created_at, channel:channels!inner(name)")
    .eq("workspace_id", parsed.data.workspaceId)
    .is("deleted_at", null)
    .ilike("body", `%${term}%`)
    .order("created_at", { ascending: false })
    .limit(30);
  if (parsed.data.channelId) q = q.eq("channel_id", parsed.data.channelId);
  const { data, error } = await q;
  if (error) return fail(friendlyDbError(error));
  return {
    ok: true,
    data: (data ?? []).map((r) => ({
      id: r.id as string,
      channel_id: r.channel_id as string,
      channel_name: (r.channel as unknown as { name: string }).name,
      sender_id: r.sender_id as string | null,
      body: r.body as string,
      created_at: r.created_at as string,
    })),
  };
}
