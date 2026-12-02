import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { MembersView } from "@/features/workspace/components/members-view";
import { requireUser } from "@/lib/auth";
import { canManageMembers, getWorkspaceOr404, listInvites, listMembers } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Anggota" };

export default async function MembersPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const { profile } = await requireUser();
  const workspace = await getWorkspaceOr404(workspaceId);
  const [members, invites] = await Promise.all([
    listMembers(workspaceId),
    canManageMembers(workspace.role) ? listInvites(workspaceId) : Promise.resolve([]),
  ]);
  return (
    <PageContainer className="max-w-[920px]">
      <PageHeader title="Anggota" description={`Orang-orang di balik ${workspace.name}.`} />
      <MembersView workspaceId={workspaceId} members={members} invites={invites} currentUserId={profile.id} role={workspace.role} />
    </PageContainer>
  );
}
