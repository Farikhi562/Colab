import { AlarmClock, ArrowRightLeft, AtSign, CalendarClock, Flag, MessageSquare, UserCheck, UserPlus, type LucideIcon } from "lucide-react";
import type { NotificationType } from "@/lib/types";

export const NOTIFICATION_META: Record<NotificationType, { icon: LucideIcon; tone: string; label: string }> = {
  TASK_ASSIGNED: { icon: UserCheck, tone: "bg-violet-100 text-violet-700", label: "Assigned" },
  TASK_MENTIONED: { icon: AtSign, tone: "bg-amber-100 text-amber-700", label: "Mention" },
  TASK_STATUS_UPDATED: { icon: ArrowRightLeft, tone: "bg-sky-100 text-sky-700", label: "Status" },
  TASK_COMMENTED: { icon: MessageSquare, tone: "bg-sky-100 text-sky-700", label: "Comment" },
  MESSAGE_MENTIONED: { icon: AtSign, tone: "bg-amber-100 text-amber-700", label: "Mention" },
  PROJECT_DEADLINE_APPROACHING: { icon: CalendarClock, tone: "bg-rose-100 text-rose-700", label: "Deadline" },
  MILESTONE_DEADLINE_APPROACHING: { icon: Flag, tone: "bg-rose-100 text-rose-700", label: "Milestone" },
  WORKSPACE_INVITATION: { icon: UserPlus, tone: "bg-emerald-100 text-emerald-700", label: "Invitation" },
  TASK_DEADLINE_APPROACHING: { icon: AlarmClock, tone: "bg-rose-100 text-rose-700", label: "Due soon" },
};
