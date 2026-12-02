import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { ProjectsView } from "@/features/projects/components/projects-view";
import { todayISO } from "@/lib/dates";
import { listProjects, listWorkspaceTasks } from "@/lib/data/projects";
import { canManageProjects, getWorkspaceOr404 } from "@/lib/data/workspaces";
import { computeProgress } from "@/lib/progress";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const workspace = await getWorkspaceOr404(workspaceId);
  const [projects, tasks] = await Promise.all([listProjects(workspaceId), listWorkspaceTasks(workspaceId)]);
  const today = todayISO();
  const stats = Object.fromEntries(projects.map((p) => [p.id, computeProgress(tasks.filter((t) => t.project_id === p.id), today)]));

  return (
    <PageContainer>
      <PageHeader title="Competition projects" description="Every competition your team is chasing, with live progress." />
      <Suspense>
        <ProjectsView workspaceId={workspaceId} projects={projects} stats={stats} canCreate={canManageProjects(workspace.role)} />
      </Suspense>
    </PageContainer>
  );
}
