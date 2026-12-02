import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-header";
import { KanbanBoard } from "@/features/tasks/components/kanban-board";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { getProjectOr404, listProjectTasks } from "@/lib/data/projects";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Papan Tugas" };

export default async function BoardPage({
  params, searchParams,
}: { params: Promise<{ workspaceId: string; projectId: string }>; searchParams: Promise<{ task?: string }> }) {
  const { workspaceId, projectId } = await params;
  const { task } = await searchParams;
  const { profile } = await requireUser();
  const workspace = await getWorkspaceOr404(workspaceId);
  const project = await getProjectOr404(workspaceId, projectId);
  const [tasks, members] = await Promise.all([listProjectTasks(projectId), listMembers(workspaceId)]);
  return (
    <PageContainer className="max-w-[1400px] lg:py-6">
      <KanbanBoard
        workspaceId={workspaceId}
        projectId={projectId}
        projectName={`${project.icon} ${project.name}`}
        initialTasks={tasks}
        members={members}
        currentUserId={profile.id}
        role={workspace.role}
        today={todayISO()}
        initialOpenTaskId={task && tasks.some((t) => t.id === task) ? task : null}
      />
    </PageContainer>
  );
}
