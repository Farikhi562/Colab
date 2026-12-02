"use client";

import { notificationText } from "@/lib/localize";
import { timeAgo } from "@/lib/dates";
import type { AppNotification } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NOTIFICATION_META } from "./meta";

export function NotificationItem({ n, onOpen, compact }: { n: AppNotification; onOpen: (n: AppNotification) => void; compact?: boolean }) {
  const meta = NOTIFICATION_META[n.type] ?? NOTIFICATION_META.TASK_ASSIGNED;
  const Icon = meta.icon;
  const unread = !n.read_at;
  return (
    <button
      type="button"
      onClick={() => onOpen(n)}
      className={cn(
        "group flex w-full gap-3 rounded-xl text-left transition hover:bg-muted/70",
        compact ? "px-2.5 py-2.5" : "px-3 py-3",
        unread && "bg-primary-soft/40",
      )}
      aria-label={`${unread ? "Belum dibaca:" : ""}${notificationText(n.title)}`}
    >
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", meta.tone)}>
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm leading-snug", unread ? "font-bold" : "font-semibold text-foreground/80")}>{notificationText(n.title)}</span>
        {n.body && <span className="mt-0.5 line-clamp-2 block text-[13px] text-muted-foreground">{notificationText(n.body)}</span>}
        <span className="mt-1 block text-xs text-muted-foreground/80">{timeAgo(n.created_at)}</span>
      </span>
      {unread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden />}
    </button>
  );
}
