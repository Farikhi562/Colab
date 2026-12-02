import { AlarmClock, ArrowRightLeft, AtSign, CalendarClock, Flag, MessageSquare, UserCheck, UserPlus, type LucideIcon } from "lucide-react";
import type { NotificationType } from "@/lib/types";

export const NOTIFICATION_META: Record<NotificationType, { icon: LucideIcon; tone: string; label: string }> = {
  TASK_ASSIGNED: { icon: UserCheck, tone: "bg-violet-100 text-violet-700", label: "Ditugaskan" },
  TASK_MENTIONED: { icon: AtSign, tone: "bg-amber-100 text-amber-700", label: "Disebut" },
  TASK_STATUS_UPDATED: { icon: ArrowRightLeft, tone: "bg-sky-100 text-sky-700", label: "Status" },
  TASK_COMMENTED: { icon: MessageSquare, tone: "bg-sky-100 text-sky-700", label: "Komentar" },
  MESSAGE_MENTIONED: { icon: AtSign, tone: "bg-amber-100 text-amber-700", label: "Disebut" },
  PROJECT_DEADLINE_APPROACHING: { icon: CalendarClock, tone: "bg-rose-100 text-rose-700", label: "Tenggat" },
  MILESTONE_DEADLINE_APPROACHING: { icon: Flag, tone: "bg-rose-100 text-rose-700", label: "Milestone" },
  WORKSPACE_INVITATION: { icon: UserPlus, tone: "bg-emerald-100 text-emerald-700", label: "Undangan" },
  TASK_DEADLINE_APPROACHING: { icon: AlarmClock, tone: "bg-rose-100 text-rose-700", label: "Segera jatuh tempo" },
};
