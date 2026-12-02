import { ProjectHeader } from "@/features/projects/components/project-header";
import { todayISO } from "@/lib/dates";
import { getProjectOr404, listProjectTasks } from "@/lib/data/projects";
import { canManageProjects, getWorkspaceOr404 } from "@/lib/data/workspaces";
import { computeProgress } from "@/lib/progress";

export default async function ProjectLayout({
  children, params,
}: { children: React.ReactNode; params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  const workspace = await getWorkspaceOr404(workspaceId);
  const project = await getProjectOr404(workspaceId, projectId);
  const tasks = await listProjectTasks(projectId);
  return (
    <>
      <ProjectHeader workspaceId={workspaceId} project={project} stats={computeProgress(tasks, todayISO())} canManage={canManageProjects(workspace.role)} />
      {children}
    </>
  );
}
