"use client";

import { useRouter } from "next/navigation";
import { ChevronsUpDown, Plus } from "lucide-react";
import { IconTile } from "@/components/ui/icon-picker";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL } from "@/lib/constants";
import type { WorkspaceWithRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { switchWorkspaceAction } from "@/features/workspace/actions";

export function WorkspaceSwitcher({
  workspaces, current, collapsed,
}: { workspaces: WorkspaceWithRole[]; current: WorkspaceWithRole; collapsed?: boolean }) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "group flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-muted data-[state=open]:bg-muted",
          collapsed && "justify-center",
        )}
        aria-label="Ganti ruang kerja"
      >
        <IconTile icon={current.icon} color={current.color} size="md" />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold leading-tight">{current.name}</span>
              <span className="block text-xs font-medium text-muted-foreground">{ROLE_LABEL[current.role]}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Ruang kerja</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={current.id}
          onValueChange={async (id) => {
            await switchWorkspaceAction(id);
            router.push(`/w/${id}`);
          }}
        >
          {workspaces.map((w) => (
            <DropdownMenuRadioItem key={w.id} value={w.id}>
              <IconTile icon={w.icon} color={w.color} size="sm" />
              <span className="truncate">{w.name}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/onboarding?step=workspace")}>
          <Plus /> Buat ruang kerja
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
