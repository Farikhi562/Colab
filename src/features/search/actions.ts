"use server";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fail } from "@/lib/errors";
import { uuid } from "@/lib/validation";
import type { ActionResult } from "@/lib/types";

export type GlobalSearchResult = { id: string; kind: string; title: string; snippet: string; context: string; href: string };

/** Every query is explicitly scoped to the active workspace and also protected by RLS. */
export async function globalSearchAction(workspaceId: string, input: string): Promise<ActionResult<GlobalSearchResult[]>> {
  if (!uuid.safeParse(workspaceId).success) return fail("Workspace tidak valid.");
  const query = input.trim().replace(/[\\%_]/g, (c) => `\\${c}`).slice(0, 80);
  if (query.length < 2) return { ok: true, data: [] };
  const { userId } = await requireUser();
  const supabase = await createClient();
  const { data: membership } = await supabase.from("workspace_members").select("workspace_id").eq("workspace_id", workspaceId).eq("user_id", userId).maybeSingle();
  if (!membership) return fail("Workspace tidak ditemukan.");
  const pattern = `%${query}%`;
  const [projects, tasks, channels, messages, resources, deliverables, milestones] = await Promise.all([
    supabase.from("projects").select("id,name,description").eq("workspace_id", workspaceId).ilike("name", pattern).limit(5),
    supabase.from("tasks").select("id,title,description,project_id,project:projects!inner(name)").eq("workspace_id", workspaceId).ilike("title", pattern).limit(5),
    supabase.from("channels").select("id,name,description").eq("workspace_id", workspaceId).ilike("name", pattern).limit(5),
    supabase.from("messages").select("id,channel_id,body,channel:channels!inner(name)").eq("workspace_id", workspaceId).is("deleted_at", null).ilike("body", pattern).order("created_at", { ascending: false }).limit(5),
    supabase.from("project_resources").select("id,title,description,project_id,project:projects!inner(name,workspace_id)").eq("project.workspace_id", workspaceId).ilike("title", pattern).limit(5),
    supabase.from("project_deliverables").select("id,title,description,project_id,project:projects!inner(name)").eq("workspace_id", workspaceId).ilike("title", pattern).limit(5),
    supabase.from("project_milestones").select("id,title,description,project_id,project:projects!inner(name,workspace_id)").eq("project.workspace_id", workspaceId).ilike("title", pattern).limit(5),
  ]);
  const failed = [projects, tasks, channels, messages, resources, deliverables, milestones].find((r) => r.error);
  if (failed?.error) return fail("Pencarian gagal. Coba lagi sebentar.");
  const results: GlobalSearchResult[] = [];
  for (const row of projects.data ?? []) results.push({ id: row.id, kind: "Project", title: row.name, snippet: row.description ?? "Project kompetisi", context: "Project", href: `/w/${workspaceId}/projects/${row.id}` });
  for (const row of tasks.data ?? []) { const p = row.project as unknown as { name: string }; results.push({ id: row.id, kind: "Task", title: row.title, snippet: row.description ?? "Task project", context: p.name, href: `/w/${workspaceId}/projects/${row.project_id}/board?task=${row.id}` }); }
  for (const row of channels.data ?? []) results.push({ id: row.id, kind: "Channel", title: `#${row.name}`, snippet: row.description ?? "Channel tim", context: "Chat", href: `/w/${workspaceId}/chat/${row.id}` });
  for (const row of messages.data ?? []) { const c = row.channel as unknown as { name: string }; results.push({ id: row.id, kind: "Pesan", title: row.body.slice(0, 90), snippet: row.body, context: `#${c.name}`, href: `/w/${workspaceId}/chat/${row.channel_id}?m=${row.id}` }); }
  for (const row of resources.data ?? []) { const p = row.project as unknown as { name: string }; results.push({ id: row.id, kind: "Resource", title: row.title, snippet: row.description ?? "File atau tautan", context: p.name, href: `/w/${workspaceId}/projects/${row.project_id}/resources` }); }
  for (const row of deliverables.data ?? []) { const p = row.project as unknown as { name: string }; results.push({ id: row.id, kind: "Deliverable", title: row.title, snippet: row.description ?? "Submission kompetisi", context: p.name, href: `/w/${workspaceId}/projects/${row.project_id}/deliverables?d=${row.id}` }); }
  for (const row of milestones.data ?? []) { const p = row.project as unknown as { name: string }; results.push({ id: row.id, kind: "Milestone", title: row.title, snippet: row.description ?? "Milestone project", context: p.name, href: `/w/${workspaceId}/projects/${row.project_id}/milestones` }); }
  return { ok: true, data: results };
}
