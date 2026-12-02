"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, FolderKanban, Hash, Megaphone, Pencil, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ROLE_LABEL } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import type { Channel, ChatMessage, Member, WorkspaceRole } from "@/lib/types";
import { deleteChannelAction } from "../actions";
import { ChannelDialog } from "./channel-dialog";
import { useChat } from "./chat-shell";
import { ChannelView } from "./channel-view";
import type { ProjectOption } from "./convert-to-task-dialog";

interface ChannelScreenProps {
  workspaceId: string;
  channel: Channel;
  members: Member[];
  projects: ProjectOption[];
  project: { id: string; name: string; icon: string; statusLabel: string; percent: number } | null;
  currentUserId: string;
  role: WorkspaceRole;
  initial: { messages: ChatMessage[]; hasOlder: boolean; hasNewer: boolean };
  anchorId: string | null;
}

export function ChannelScreen({ workspaceId, channel, members, projects, project, currentUserId, role, initial, anchorId }: ChannelScreenProps) {
  const { openSearch, openChannels } = useChat();
  const [details, setDetails] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const canManage = role === "owner" || role === "admin";
  const deletable = canManage && !channel.is_default && !channel.project_id;
  const Icon = channel.project_id ? FolderKanban : channel.name === "announcements" ? Megaphone : Hash;

  const header = (
    <div className="flex min-w-0 items-center gap-2">
      <button
        onClick={openChannels}
        className="flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-left hover:bg-muted lg:pointer-events-none lg:px-0"
        aria-label="Switch channel"
      >
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate text-[15px] font-extrabold">{channel.name}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground lg:hidden" />
      </button>
      {channel.description && <span className="hidden truncate border-l pl-3 text-[13px] text-muted-foreground md:block">{channel.description}</span>}
    </div>
  );

  return (
    <>
      <ChannelView
        key={`${channel.id}:${anchorId ?? "latest"}`}
        workspaceId={workspaceId}
        channel={channel}
        members={members}
        projects={projects}
        currentUserId={currentUserId}
        role={role}
        initialMessages={initial.messages}
        initialHasOlder={initial.hasOlder}
        initialHasNewer={initial.hasNewer}
        anchorId={anchorId}
        header={header}
        onOpenSearch={openSearch}
        onOpenDetails={() => setDetails(true)}
      />

      <Sheet open={details} onOpenChange={setDetails}>
        <SheetContent side="right" className="sm:max-w-sm">
          <div className="border-b px-5 py-4 pr-12">
            <SheetTitle className="flex items-center gap-2 text-lg font-extrabold"><Icon className="size-5 text-primary" /> {channel.name}</SheetTitle>
            <SheetDescription className="mt-1 text-sm text-muted-foreground">{channel.description || "No description yet."}</SheetDescription>
          </div>
          <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-4">
            <dl className="grid grid-cols-[96px_1fr] gap-y-2.5 text-sm">
              <dt className="font-medium text-muted-foreground">Type</dt>
              <dd className="font-semibold">{channel.project_id ? "Project channel" : channel.is_default ? "Default workspace channel" : "Workspace channel"}</dd>
              <dt className="font-medium text-muted-foreground">Created</dt>
              <dd className="font-semibold">{formatDate(channel.created_at)}</dd>
              <dt className="font-medium text-muted-foreground">Access</dt>
              <dd className="font-semibold">Everyone in the workspace</dd>
            </dl>
            {project && (
              <Link href={`/w/${workspaceId}/projects/${project.id}`} className="mt-5 flex items-center gap-3 rounded-xl border bg-card p-3 shadow-soft transition hover:border-primary/40">
                <span className="text-2xl" aria-hidden>{project.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{project.name}</span>
                  <span className="text-xs text-muted-foreground">{project.statusLabel} · {project.percent}% complete</span>
                </span>
              </Link>
            )}
            <h3 className="mt-6 mb-2 flex items-center gap-1.5 text-[13px] font-bold"><Users className="size-4" /> Members · {members.length}</h3>
            <ul className="flex flex-col gap-1">
              {members.map((m) => (
                <li key={m.user_id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
                  <UserAvatar name={m.profile.full_name} src={m.profile.avatar_url} seed={m.user_id} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{m.profile.full_name}{m.user_id === currentUserId && " (you)"}</span>
                  <span className="text-xs text-muted-foreground">{ROLE_LABEL[m.role]}</span>
                </li>
              ))}
            </ul>
          </div>
          {canManage && (
            <div className="flex gap-2 border-t px-5 py-3">
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
              {deletable && <Button variant="destructive-ghost" size="sm" onClick={() => setDeleting(true)}><Trash2 /> Delete channel</Button>}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {canManage && <ChannelDialog workspaceId={workspaceId} channel={channel} open={editing} onOpenChange={setEditing} />}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete #${channel.name}?`}
        description="All messages in this channel will be permanently deleted. Tasks created from them are kept."
        confirmText={channel.name}
        confirmLabel="Delete channel"
        destructive
        onConfirm={async () => {
          const res = await deleteChannelAction(workspaceId, channel.id);
          if (res && !res.ok) toast.error(res.error);
        }}
      />
    </>
  );
}
