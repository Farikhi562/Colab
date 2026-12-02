"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { fail, friendlyDbError, zodFail } from "@/lib/errors";
import type { ActionResult, WorkspaceRole } from "@/lib/types";
import { inviteSchema, uuid, workspaceSchema } from "@/lib/validation";

async function rememberWorkspace(id: string) {
  (await cookies()).set("last_workspace", id, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
}

export async function createWorkspaceAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  await requireUser();
  const parsed = workspaceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_workspace", {
    _name: parsed.data.name,
    _icon: parsed.data.icon,
    _color: parsed.data.color,
    _description: parsed.data.description,
  });
  if (error || !data) return fail(friendlyDbError(error));
  await rememberWorkspace(data as string);
  revalidatePath("/", "layout");
  return { ok: true, data: { id: data as string } };
}

export async function updateWorkspaceAction(workspaceId: string, input: unknown): Promise<ActionResult> {
  if (!uuid.safeParse(workspaceId).success) return fail("Ruang kerja tidak valid");
  const parsed = workspaceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .update({ name: parsed.data.name, description: parsed.data.description, icon: parsed.data.icon, color: parsed.data.color })
    .eq("id", workspaceId)
    .select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik ruang kerja yang bisa mengubah pengaturan.");
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: undefined, message: "Ruang kerja diperbarui" };
}

export async function deleteWorkspaceAction(workspaceId: string): Promise<ActionResult> {
  if (!uuid.safeParse(workspaceId).success) return fail("Ruang kerja tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.from("workspaces").delete().eq("id", workspaceId).select("id");
  if (error) return fail(friendlyDbError(error));
  if (!data?.length) return fail("Hanya pemilik ruang kerja yang bisa menghapusnya.");
  (await cookies()).delete("last_workspace");
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function switchWorkspaceAction(workspaceId: string) {
  if (uuid.safeParse(workspaceId).success) await rememberWorkspace(workspaceId);
}

export async function createInviteAction(input: unknown): Promise<ActionResult<{ url: string; expiresAt: string }>> {
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_workspace_invite", {
    _workspace_id: parsed.data.workspaceId,
    _role: parsed.data.role,
    _email: parsed.data.email,
    _expires_in_hours: parsed.data.expiresInHours,
  });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) return fail(friendlyDbError(error));
  revalidatePath(`/w/${parsed.data.workspaceId}/members`);
  return { ok: true, data: { url: `${env.siteUrl}/invite/${row.token}`, expiresAt: row.expires_at } };
}

export async function revokeInviteAction(workspaceId: string, inviteId: string): Promise<ActionResult> {
  if (!uuid.safeParse(inviteId).success) return fail("Undangan tidak valid");
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_workspace_invite", { _invite_id: inviteId });
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}/members`);
  return { ok: true, data: undefined, message: "Undangan dicabut" };
}

export async function acceptInviteAction(token: string): Promise<ActionResult> {
  await requireUser();
  if (!/^[0-9a-f]{48}$/.test(token)) return fail("Tautan undangan tidak valid");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_workspace_invite", { _token: token });
  if (error || !data) return fail(friendlyDbError(error));
  await rememberWorkspace(data as string);
  revalidatePath("/", "layout");
  redirect(`/w/${data}?joined=1`);
}

export async function updateMemberRoleAction(workspaceId: string, userId: string, role: WorkspaceRole): Promise<ActionResult> {
  if (!uuid.safeParse(userId).success || !["admin", "member"].includes(role)) return fail("Permintaan tidak valid");
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_member_role", { _workspace_id: workspaceId, _user_id: userId, _role: role });
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: undefined, message: "Peran diperbarui" };
}

export async function removeMemberAction(workspaceId: string, userId: string): Promise<ActionResult> {
  if (!uuid.safeParse(userId).success) return fail("Permintaan tidak valid");
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_workspace_member", { _workspace_id: workspaceId, _user_id: userId });
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: undefined, message: "Anggota dikeluarkan" };
}

export async function leaveWorkspaceAction(workspaceId: string): Promise<ActionResult> {
  const { userId } = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_workspace_member", { _workspace_id: workspaceId, _user_id: userId });
  if (error) return fail(friendlyDbError(error));
  (await cookies()).delete("last_workspace");
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function transferOwnershipAction(workspaceId: string, userId: string): Promise<ActionResult> {
  if (!uuid.safeParse(userId).success) return fail("Permintaan tidak valid");
  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_workspace_ownership", { _workspace_id: workspaceId, _new_owner_id: userId });
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/w/${workspaceId}`, "layout");
  return { ok: true, data: undefined, message: "Kepemilikan dipindahkan" };
}
