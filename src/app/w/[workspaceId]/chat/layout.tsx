import { ChatShell } from "@/features/chat/components/chat-shell";
import { listChannels } from "@/lib/data/chat";
import { listProjects } from "@/lib/data/projects";
import { canManageMembers, getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";

export default async function ChatLayout({ children, params }: { children: React.ReactNode; params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const workspace = await getWorkspaceOr404(workspaceId);
  const [channels, members, projects] = await Promise.all([listChannels(workspaceId), listMembers(workspaceId), listProjects(workspaceId)]);
  const projectNames = Object.fromEntries(projects.map((p) => [p.id, { name: p.name, icon: p.icon }]));
  return (
    <ChatShell
      workspaceId={workspaceId}
      workspaceName={workspace.name}
      channels={channels}
      projectNames={projectNames}
      members={members}
      canManage={canManageMembers(workspace.role)}
    >
      {children}
    </ChatShell>
  );
}
