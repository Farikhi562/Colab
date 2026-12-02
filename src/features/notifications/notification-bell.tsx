"use client";

import * as React from "react";
import Link from "next/link";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Bell, CheckCheck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { NotificationItem } from "./notification-item";
import { useNotificationsContext } from "./use-notifications";

export function NotificationBell({ workspaceId, className }: { workspaceId: string; className?: string }) {
  const [open, setOpen] = React.useState(false);
  const { items, unread, error, reload, markAll, open: openItem } = useNotificationsContext();
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger
        className={cn("relative rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground data-[state=open]:bg-muted", className)}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-sidebar animate-pop" aria-hidden>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 flex max-h-[min(560px,80dvh)] w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border bg-popover shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-[15px] font-bold">Notifications {unread > 0 && <span className="text-primary">· {unread}</span>}</h2>
            <button
              onClick={markAll}
              disabled={unread === 0}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-primary transition hover:bg-primary-soft disabled:pointer-events-none disabled:opacity-40"
            >
              <CheckCheck className="size-3.5" /> Mark all as read
            </button>
          </div>
          <div className="scrollbar-thin flex-1 overflow-y-auto p-1.5">
            {error ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                Couldn&apos;t load notifications. <button className="font-semibold text-primary underline" onClick={() => reload()}>Retry</button>
              </p>
            ) : items === null ? (
              <div className="flex flex-col gap-2 p-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <span className="text-3xl" aria-hidden>🔕</span>
                <p className="text-sm font-bold">You&apos;re all caught up</p>
                <p className="text-[13px] text-muted-foreground">Assignments, mentions and deadline reminders will show up here.</p>
              </div>
            ) : (
              items.map((n) => (
                <NotificationItem
                  key={n.id}
                  n={n}
                  compact
                  onOpen={(x) => {
                    setOpen(false);
                    void openItem(x);
                  }}
                />
              ))
            )}
          </div>
          <Link
            href={`/w/${workspaceId}/notifications`}
            onClick={() => setOpen(false)}
            className="border-t px-4 py-2.5 text-center text-[13px] font-semibold text-primary transition hover:bg-muted"
          >
            View all notifications
          </Link>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
