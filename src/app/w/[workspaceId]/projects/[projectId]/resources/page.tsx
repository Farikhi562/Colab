import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-header";
import { ResourceHub } from "@/features/resources/components/resource-hub";
import { requireUser } from "@/lib/auth";
import { getProjectOr404, listProjectTasks } from "@/lib/data/projects";
import { listDeliverables, listProjectResources } from "@/lib/data/resources";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "File & Tautan" };

export default async function ResourcesPage({ params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  const { profile } = await requireUser();
  const workspace = await getWorkspaceOr404(workspaceId);
  await getProjectOr404(workspaceId, projectId);
  const [resources, members, tasks, deliverables] = await Promise.all([
    listProjectResources(projectId),
    listMembers(workspaceId),
    listProjectTasks(projectId),
    listDeliverables(projectId),
  ]);
  return (
    <PageContainer className="max-w-[1080px]">
      <ResourceHub
        workspaceId={workspaceId}
        projectId={projectId}
        initial={resources}
        members={members}
        taskTitles={Object.fromEntries(tasks.map((t) => [t.id, t.title]))}
        deliverableTitles={Object.fromEntries(deliverables.map((d) => [d.id, d.title]))}
        currentUserId={profile.id}
        role={workspace.role}
      />
    </PageContainer>
  );
}
