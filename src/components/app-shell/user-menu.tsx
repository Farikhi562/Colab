"use client";

import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/features/auth/actions";

export function UserMenu({ profile, workspaceId, collapsed }: { profile: Profile; workspaceId: string; collapsed?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn("flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-muted data-[state=open]:bg-muted", collapsed && "justify-center")}
        aria-label="Account menu"
      >
        <UserAvatar name={profile.full_name} src={profile.avatar_url} seed={profile.id} size="md" />
        {!collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold leading-tight">{profile.full_name || "You"}</span>
            <span className="block truncate text-xs text-muted-foreground">{profile.email}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <span className="block truncate text-sm font-semibold text-foreground">{profile.full_name}</span>
          <span className="block truncate text-xs font-medium">{profile.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/w/${workspaceId}/profile`}>
            <UserRound /> Profile settings
          </Link>
        </DropdownMenuItem>
        <form action={signOutAction}>
          <DropdownMenuItem asChild destructive>
            <button type="submit" className="w-full">
              <LogOut /> Sign out
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
