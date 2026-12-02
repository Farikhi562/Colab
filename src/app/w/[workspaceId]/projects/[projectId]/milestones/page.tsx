import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-header";
import { MilestoneTimeline } from "@/features/milestones/components/milestone-timeline";
import { todayISO } from "@/lib/dates";
import { getProjectOr404, listMilestones } from "@/lib/data/projects";
import { canManageProjects, getWorkspaceOr404 } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Milestones" };

export default async function MilestonesPage({ params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  const workspace = await getWorkspaceOr404(workspaceId);
  await getProjectOr404(workspaceId, projectId);
  const milestones = await listMilestones(projectId);
  return (
    <PageContainer className="max-w-[820px]">
      <MilestoneTimeline workspaceId={workspaceId} projectId={projectId} milestones={milestones} canManage={canManageProjects(workspace.role)} today={todayISO()} />
    </PageContainer>
  );
}
