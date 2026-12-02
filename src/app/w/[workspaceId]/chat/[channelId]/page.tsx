import type { Metadata } from "next";
import { ChannelScreen } from "@/features/chat/components/channel-screen";
import { requireUser } from "@/lib/auth";
import { fetchAround, fetchMessages } from "@/lib/chat-queries";
import { PROJECT_STATUS } from "@/lib/constants";
import { getChannelOr404 } from "@/lib/data/chat";
import { listProjects, listProjectTasks } from "@/lib/data/projects";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";
import { computeProgress } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Obrolan Tim" };

export default async function ChannelPage({
  params, searchParams,
}: { params: Promise<{ workspaceId: string; channelId: string }>; searchParams: Promise<{ m?: string }> }) {
  const { workspaceId, channelId } = await params;
  const { m } = await searchParams;
  const { profile } = await requireUser();
  const workspace = await getWorkspaceOr404(workspaceId);
  const channel = await getChannelOr404(workspaceId, channelId);
  const supabase = await createClient();

  const anchorId = m && /^[0-9a-f-]{36}$/i.test(m) ? m : null;
  const around = anchorId ? await fetchAround(supabase, channelId, anchorId) : null;
  const initial = around ?? { ...(await fetchMessages(supabase, channelId)), hasNewer: false };

  const [members, projects] = await Promise.all([listMembers(workspaceId), listProjects(workspaceId)]);
  const p = channel.project_id ? projects.find((x) => x.id === channel.project_id) : undefined;
  const project = p
    ? { id: p.id, name: p.name, icon: p.icon, statusLabel: PROJECT_STATUS[p.status].label, percent: computeProgress(await listProjectTasks(p.id)).percent }
    : null;

  return (
    <ChannelScreen
      workspaceId={workspaceId}
      channel={channel}
      members={members}
      projects={projects.map((x) => ({ id: x.id, name: x.name, icon: x.icon, status: x.status }))}
      project={project}
      currentUserId={profile.id}
      role={workspace.role}
      initial={initial}
      anchorId={around ? anchorId : null}
    />
  );
}
