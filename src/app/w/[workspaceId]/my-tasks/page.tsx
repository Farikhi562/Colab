import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { MyTasksView } from "@/features/tasks/components/my-tasks-view";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { listProjects, listWorkspaceTasks } from "@/lib/data/projects";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "My Tasks" };

export default async function MyTasksPage({
  params, searchParams,
}: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ task?: string }> }) {
  const { workspaceId } = await params;
  const { task } = await searchParams;
  const { profile } = await requireUser();
  const workspace = await getWorkspaceOr404(workspaceId);
  const [tasks, projects, members] = await Promise.all([listWorkspaceTasks(workspaceId), listProjects(workspaceId), listMembers(workspaceId)]);
  const mine = tasks.filter((t) => t.assignee_id === profile.id);

  return (
    <PageContainer className="max-w-[980px]">
      <PageHeader title="My Tasks" description="Everything assigned to you in this workspace, in one list." />
      <MyTasksView
        workspaceId={workspaceId}
        tasks={mine}
        projects={projects.map((p) => ({ id: p.id, name: p.name, icon: p.icon, color: p.color }))}
        members={members}
        currentUserId={profile.id}
        role={workspace.role}
        today={todayISO()}
        initialOpenTaskId={task && mine.some((t) => t.id === task) ? task : null}
      />
    </PageContainer>
  );
}
