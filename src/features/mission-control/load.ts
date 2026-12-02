import "server-only";
import { listActivity, listMilestones, listProjects } from "@/lib/data/projects";
import { listDeliverables } from "@/lib/data/resources";
import { listMembers, listMyWorkspaces } from "@/lib/data/workspaces";
import { createClient } from "@/lib/supabase/server";
import { TASK_COLUMNS_CLIENT } from "@/lib/task-columns";
import type { Task } from "@/lib/types";
import { LIMITS, type ContextLimits, type ProjectData, type ProjectMessage } from "./facts";

/**
 * Everything Mission Control may see, for one project. Returns null unless the
 * signed-in user is a member of the workspace and the project belongs to it.
 * Runs on the user's own session, so row level security applies too.
 */
export async function loadProjectData(workspaceId: string, projectId: string, limits: ContextLimits = LIMITS): Promise<ProjectData | null> {
  const workspaces = await listMyWorkspaces();
  if (!workspaces.some((w) => w.id === workspaceId)) return null;
  const project = (await listProjects(workspaceId)).find((p) => p.id === projectId);
  if (!project) return null;

  const supabase = await createClient();
  const [tasks, deliverables, milestones, activities, members, channels] = await Promise.all([
    supabase.from("tasks").select(TASK_COLUMNS_CLIENT).eq("workspace_id", workspaceId).eq("project_id", projectId).limit(500),
    listDeliverables(projectId),
    listMilestones(projectId),
    listActivity({ workspaceId, projectId, limit: limits.activities }),
    listMembers(workspaceId),
    supabase.from("channels").select("id").eq("workspace_id", workspaceId).eq("project_id", projectId),
  ]);
  if (tasks.error) throw new Error(tasks.error.message);
  if (channels.error) throw new Error(channels.error.message);

  let messages: ProjectMessage[] = [];
  const channelIds = (channels.data ?? []).map((c) => c.id as string);
  if (channelIds.length) {
    const { data, error } = await supabase
      .from("messages")
      .select("id, channel_id, sender_id, body, created_at")
      .eq("workspace_id", workspaceId)
      .in("channel_id", channelIds)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(limits.messages);
    if (error) throw new Error(error.message);
    messages = (data ?? []).map((m) => ({
      id: m.id as string,
      channelId: m.channel_id as string,
      senderId: m.sender_id as string | null,
      body: m.body as string,
      createdAt: m.created_at as string,
    }));
  }

  return {
    project,
    tasks: (tasks.data ?? []) as unknown as Task[],
    deliverables: deliverables.filter((d) => d.workspace_id === workspaceId),
    milestones,
    activities,
    messages,
    // Names only: emails never leave the app.
    members: members.map((m) => ({ id: m.user_id, name: m.profile.full_name })),
  };
}
