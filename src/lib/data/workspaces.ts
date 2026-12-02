import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import type { Invite, Member, WorkspaceRole, WorkspaceWithRole } from "@/lib/types";

const WORKSPACE_COLUMNS = "id, name, description, icon, color, created_by, created_at, updated_at";

/** All workspaces the current user belongs to, with their role. */
export const listMyWorkspaces = cache(async (): Promise<WorkspaceWithRole[]> => {
  const { userId } = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_members")
    .select(`role, created_at, workspace:workspaces!inner(${WORKSPACE_COLUMNS})`)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    ...(row.workspace as unknown as Omit<WorkspaceWithRole, "role">),
    role: row.role as WorkspaceRole,
  }));
});

/** A workspace the user belongs to, or 404. RLS guarantees non-members get nothing. */
export const getWorkspaceOr404 = cache(async (workspaceId: string): Promise<WorkspaceWithRole> => {
  if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) notFound();
  const all = await listMyWorkspaces();
  const ws = all.find((w) => w.id === workspaceId);
  if (!ws) notFound();
  return ws;
});

export const listMembers = cache(async (workspaceId: string): Promise<Member[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_members")
    .select("user_id, role, created_at, profile:profiles!inner(id, email, full_name, avatar_url)")
    .eq("workspace_id", workspaceId);
  if (error) throw new Error(error.message);
  const order: Record<WorkspaceRole, number> = { owner: 0, admin: 1, member: 2 };
  return (data ?? [])
    .map((row) => ({
      user_id: row.user_id as string,
      role: row.role as WorkspaceRole,
      joined_at: row.created_at as string,
      profile: row.profile as unknown as Member["profile"],
    }))
    .sort((a, b) => order[a.role] - order[b.role] || a.profile.full_name.localeCompare(b.profile.full_name));
});

export async function listInvites(workspaceId: string): Promise<Invite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_invites")
    .select("id, workspace_id, email, role, max_uses, use_count, expires_at, revoked_at, created_by, created_at")
    .eq("workspace_id", workspaceId)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) return []; // members (non-admins) simply see no invites
  return (data ?? []) as Invite[];
}

export function canManageMembers(role: WorkspaceRole) {
  return role === "owner" || role === "admin";
}
export function canManageProjects(role: WorkspaceRole) {
  return role === "owner" || role === "admin";
}
export function canEditWorkspace(role: WorkspaceRole) {
  return role === "owner";
}
