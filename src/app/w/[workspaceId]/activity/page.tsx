import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { ActivityView } from "@/features/activity/activity-view";
import { listProjects } from "@/lib/data/projects";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const workspace = await getWorkspaceOr404(workspaceId);
  const [members, projects] = await Promise.all([listMembers(workspaceId), listProjects(workspaceId)]);
  return (
    <PageContainer className="max-w-[860px]">
      <PageHeader title="Activity" description={`What's been happening in ${workspace.name}.`} />
      <ActivityView workspaceId={workspaceId} members={members} projects={projects.map((p) => ({ id: p.id, name: p.name, icon: p.icon }))} />
    </PageContainer>
  );
}
