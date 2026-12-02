import "server-only";
import { listProjects, listWorkspaceTasks } from "@/lib/data/projects";
import { listMyWorkspaces } from "@/lib/data/workspaces";
import { DELIVERABLE_COLUMNS } from "@/lib/resource-columns";
import { createClient } from "@/lib/supabase/server";
import type { Deliverable } from "@/lib/types";
import type { PersonalData } from "./context";

/** The user's own work in one workspace. Returns null for non-members. */
export async function loadPersonalData(workspaceId: string, userId: string): Promise<PersonalData | null> {
  if (!(await listMyWorkspaces()).some((w) => w.id === workspaceId)) return null;
  const supabase = await createClient();
  const [projects, tasks, deliverables] = await Promise.all([
    listProjects(workspaceId),
    listWorkspaceTasks(workspaceId),
    supabase.from("project_deliverables").select(DELIVERABLE_COLUMNS).eq("workspace_id", workspaceId).eq("assignee_id", userId).limit(50),
  ]);
  if (deliverables.error) throw new Error(deliverables.error.message);
  return {
    projects,
    tasks: tasks.filter((t) => t.assignee_id === userId),
    deliverables: (deliverables.data ?? []) as unknown as Deliverable[],
  };
}
