import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Activity, Milestone, Project, Task } from "@/lib/types";

export const PROJECT_COLUMNS =
  "id, workspace_id, name, competition_name, category, organizer, description, competition_info, icon, color, registration_deadline, submission_deadline, status, created_by, created_at, updated_at";
export { TASK_COLUMNS_CLIENT as TASK_COLUMNS } from "@/lib/task-columns";
import { TASK_COLUMNS_CLIENT as TASK_COLUMNS } from "@/lib/task-columns";
export const MILESTONE_COLUMNS = "id, project_id, title, description, due_date, status, position, created_at, updated_at";

export const listProjects = cache(async (workspaceId: string): Promise<Project[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Project[];
});

export const getProjectOr404 = cache(async (workspaceId: string, projectId: string): Promise<Project> => {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) notFound();
  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq("id", projectId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!data) notFound();
  return data as Project;
});

export const listWorkspaceTasks = cache(async (workspaceId: string): Promise<Task[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_COLUMNS)
    .eq("workspace_id", workspaceId)
    .order("position", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Task[];
});

export const listProjectTasks = cache(async (projectId: string): Promise<Task[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_COLUMNS)
    .eq("project_id", projectId)
    .order("position", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Task[];
});

export const listMilestones = cache(async (projectId: string): Promise<Milestone[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_milestones")
    .select(MILESTONE_COLUMNS)
    .eq("project_id", projectId)
    .order("position", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Milestone[];
});

export async function listActivity(opts: { workspaceId: string; projectId?: string; limit?: number }): Promise<Activity[]> {
  const supabase = await createClient();
  let q = supabase
    .from("activity_log")
    .select("id, workspace_id, project_id, actor_id, action, entity_type, entity_id, metadata, created_at")
    .eq("workspace_id", opts.workspaceId)
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 12);
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Activity[];
}
