import Link from "next/link";
import { ArrowRightLeft, CalendarClock, FileUp, Link2, Package, Send, CheckCircle2, Flag, FolderPlus, Hash, ListPlus, LogOut, Mail, MessageSquare, MessagesSquare, PlusCircle, Shield, Trash2, UserCheck, UserMinus, UserPlus } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { DELIVERABLE_STATUS, PROJECT_STATUS, TASK_STATUS } from "@/lib/constants";
import { formatDate, timeAgo } from "@/lib/dates";
import type { Activity, DeliverableStatus, Member, ProjectStatus, TaskStatus } from "@/lib/types";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "project.created": FolderPlus,
  "project.status_changed": ArrowRightLeft,
  "task.created": PlusCircle,
  "task.status_changed": ArrowRightLeft,
  "task.assigned": UserCheck,
  "task.deleted": Trash2,
  "comment.added": MessageSquare,
  "milestone.created": Flag,
  "milestone.completed": CheckCircle2,
  "member.joined": UserPlus,
  "member.invited": Mail,
  "member.role_changed": Shield,
  "member.removed": UserMinus,
  "member.left": LogOut,
  "task.due_changed": CalendarClock,
  "task.priority_changed": Flag,
  "task.created_from_message": ListPlus,
  "project.deadline_changed": CalendarClock,
  "milestone.updated": Flag,
  "channel.created": Hash,
  "message.sent": MessagesSquare,
  "deliverable.created": Package,
  "deliverable.status_changed": ArrowRightLeft,
  "deliverable.submitted": Send,
  "resource.uploaded": FileUp,
  "resource.link_added": Link2,
};

export const ACTIVITY_CATEGORIES = {
  project: [
    "project.created", "project.status_changed", "project.deadline_changed", "milestone.created", "milestone.completed", "milestone.updated",
    "deliverable.created", "deliverable.status_changed", "deliverable.submitted", "resource.uploaded", "resource.link_added",
  ],
  task: ["task.created", "task.status_changed", "task.assigned", "task.deleted", "task.due_changed", "task.priority_changed", "task.created_from_message", "comment.added"],
  member: ["member.joined", "member.invited", "member.role_changed", "member.removed", "member.left"],
  discussion: ["message.sent", "channel.created", "task.created_from_message"],
} as const;

function describe(a: Activity): React.ReactNode {
  const m = a.metadata as Record<string, string | undefined>;
  const b = (s?: string) => <span className="font-semibold text-foreground">{s}</span>;
  switch (a.action) {
    case "project.created": return <>created project {b(m.name)}</>;
    case "project.status_changed": return <>moved {b(m.name)} to {b(PROJECT_STATUS[m.to as ProjectStatus]?.label)}</>;
    case "task.created": return <>added task {b(m.title)}</>;
    case "task.status_changed":
      return m.to === "done" ? <>completed {b(m.title)} ✅</> : <>moved {b(m.title)} to {b(TASK_STATUS[m.to as TaskStatus]?.label)}</>;
    case "task.assigned": return <>assigned {b(m.title)} to {b(m.assignee_name)}</>;
    case "task.deleted": return <>deleted task {b(m.title)}</>;
    case "comment.added": return <>commented on {b(m.title)}</>;
    case "milestone.created": return <>added milestone {b(m.title)}</>;
    case "milestone.completed": return <>reached milestone {b(m.title)} 🎉</>;
    case "member.joined": return <>joined the workspace 👋</>;
    case "member.invited": return m.email ? <>invited {b(m.email)} as {m.role}</> : <>created an invite link ({m.role})</>;
    case "member.role_changed": return <>changed {b(m.name)}&apos;s role to {b(m.to)}</>;
    case "member.removed": return <>removed {b(m.name)} from the workspace</>;
    case "member.left": return <>left the workspace</>;
    case "task.due_changed": return m.to ? <>set the deadline of {b(m.title)} to {b(formatDate(m.to, "d MMM"))}</> : <>removed the deadline of {b(m.title)}</>;
    case "task.priority_changed": return <>changed priority of {b(m.title)} to {b(m.to)}</>;
    case "task.created_from_message": return <>turned a chat message into task {b(m.title)} 💬→✅</>;
    case "project.deadline_changed": return <>updated deadlines for {b(m.name)}</>;
    case "milestone.updated": return <>updated milestone {b(m.title)}</>;
    case "channel.created": return <>created channel {b(`#${m.channel ?? m.name}`)}</>;
    case "deliverable.created": return <>added deliverable {b(m.title)}</>;
    case "deliverable.status_changed": return <>moved deliverable {b(m.title)} to {b(DELIVERABLE_STATUS[m.to as DeliverableStatus]?.label)}</>;
    case "deliverable.submitted": return <>confirmed submission of {b(m.title)} 🚀</>;
    case "resource.uploaded": return <>uploaded {b(m.title)}{m.task_id ? " to a task" : m.deliverable_id ? " to a deliverable" : ""}</>;
    case "resource.link_added": return <>saved link {b(m.title)}</>;
    case "message.sent": return <>posted in {b(`#${m.channel}`)}{m.excerpt ? <span className="text-muted-foreground">: “{m.excerpt}”</span> : null}</>;
    default: return a.action;
  }
}

export function activityHref(a: Activity): string | null {
  const m = a.metadata as Record<string, string | undefined>;
  const ws = `/w/${a.workspace_id}`;
  if (a.action === "message.sent" && a.entity_id) return `${ws}/chat/${a.entity_id}${m.message_id ? `?m=${m.message_id}` : ""}`;
  if (a.action === "channel.created" && a.entity_id) return `${ws}/chat/${a.entity_id}`;
  if (a.entity_type === "task" && a.entity_id && a.project_id && a.action !== "task.deleted") return `${ws}/projects/${a.project_id}/board?task=${a.entity_id}`;
  if (a.entity_type === "milestone" && a.project_id) return `${ws}/projects/${a.project_id}/milestones`;
  if (a.entity_type === "deliverable" && a.entity_id && a.project_id) return `${ws}/projects/${a.project_id}/deliverables?d=${a.entity_id}`;
  if (a.entity_type === "resource" && a.project_id) return `${ws}/projects/${a.project_id}/resources`;
  if (a.project_id) return `${ws}/projects/${a.project_id}`;
  if (a.action.startsWith("member.")) return `${ws}/members`;
  return null;
}

export function ActivityFeed({ items, members, emptyText = "Activity from your team will show up here." }: { items: Activity[]; members: Member[]; emptyText?: string }) {
  if (items.length === 0) return <EmptyState compact emoji="🌱" title="Masih sepi di sini" description={emptyText} className="border-none bg-transparent" />;
  const byId = new Map(members.map((m) => [m.user_id, m]));
  return (
    <ol className="flex flex-col">
      {items.map((a) => {
        const actor = a.actor_id ? byId.get(a.actor_id) : undefined;
        const Icon = ICONS[a.action] ?? PlusCircle;
        return (
          <li key={a.id} className="relative flex gap-3 rounded-xl px-2 py-2.5 transition hover:bg-muted/50">
            {activityHref(a) && <Link href={activityHref(a)!} className="absolute inset-0 rounded-xl" aria-label="Open related item" />}
            <span className="relative">
              <UserAvatar name={actor?.profile.full_name ?? "Former member"} src={actor?.profile.avatar_url} seed={a.actor_id ?? "x"} size="sm" />
              <span className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full bg-card ring-1 ring-border">
                <Icon className="size-2.5 text-primary" />
              </span>
            </span>
            <p className="min-w-0 flex-1 text-[13px] leading-snug text-muted-foreground">
              <span className="font-semibold text-foreground">{actor?.profile.full_name ?? "Someone"}</span> {describe(a)}
              <span className="mt-0.5 block text-xs text-muted-foreground/80">{timeAgo(a.created_at)}</span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
