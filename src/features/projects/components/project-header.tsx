"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconTile } from "@/components/ui/icon-picker";
import { Progress } from "@/components/ui/progress";
import { PROJECT_STATUS, PROJECT_STATUS_KEYS } from "@/lib/constants";
import type { ProgressStats } from "@/lib/progress";
import type { Project, ProjectStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { deleteProjectAction, updateProjectStatusAction } from "../actions";
import { ProjectFormDialog } from "./project-form-dialog";
import { ProjectStatusBadge } from "./project-status-badge";

export function ProjectHeader({
  workspaceId, project, stats, canManage,
}: { workspaceId: string; project: Project; stats: ProgressStats; canManage: boolean }) {
  const pathname = usePathname();
  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const base = `/w/${workspaceId}/projects/${project.id}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/board`, label: "Task Board" },
    { href: `${base}/discussion`, label: "Discussion" },
    { href: `${base}/milestones`, label: "Milestones" },
    { href: `${base}/resources`, label: "Resources" },
    { href: `${base}/deliverables`, label: "Deliverables" },
    { href: `${base}/submission`, label: "Submission Center" },
    { href: `${base}/calendar`, label: "Calendar" },
  ];

  async function changeStatus(status: string) {
    const res = await updateProjectStatusAction(workspaceId, project.id, status as ProjectStatus);
    if (!res.ok) toast.error(res.error);
    else toast.success(`Status: ${PROJECT_STATUS[status as ProjectStatus].label}`);
  }

  return (
    <div className="border-b bg-card/60">
      <div className="mx-auto w-full max-w-[1240px] px-4 pt-5 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1 text-[13px] font-semibold text-muted-foreground">
          <Link href={`/w/${workspaceId}/projects`} className="hover:text-foreground">Projects</Link>
          <ChevronRight className="size-3.5" />
          <span className="truncate text-foreground/80">{project.name}</span>
        </nav>
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <IconTile icon={project.icon} color={project.color} size="lg" />
            <div className="min-w-0">
              <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-[1.4rem]">{project.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                {canManage ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger className="rounded-full" aria-label="Change project status">
                      <ProjectStatusBadge status={project.status} className="cursor-pointer hover:brightness-95" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuLabel>Project status</DropdownMenuLabel>
                      <DropdownMenuRadioGroup value={project.status} onValueChange={changeStatus}>
                        {PROJECT_STATUS_KEYS.map((s) => (
                          <DropdownMenuRadioItem key={s} value={s}>
                            <span className={cn("size-2 rounded-full", PROJECT_STATUS[s].dot)} /> {PROJECT_STATUS[s].label}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <ProjectStatusBadge status={project.status} />
                )}
                {project.category && <span className="truncate">{project.category}</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-full min-w-[180px] md:w-52">
              <div className="mb-1.5 flex justify-between text-xs font-semibold">
                <span className="text-muted-foreground">{stats.done}/{stats.total} tasks done</span>
                <span className="tabular-nums">{stats.percent}%</span>
              </div>
              <Progress value={stats.percent} label="Project progress" />
            </div>
            {canManage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="Project actions"><MoreHorizontal /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setEditOpen(true)}><Pencil /> Edit details</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => setDeleteOpen(true)}><Trash2 /> Delete project</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
        <nav aria-label="Project sections" className="scrollbar-thin -mb-px mt-4 flex gap-1 overflow-x-auto">
          {tabs.map((t) => {
            const active = pathname === t.href;
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors",
                  active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {canManage && (
        <>
          <ProjectFormDialog workspaceId={workspaceId} project={project} open={editOpen} onOpenChange={setEditOpen} />
          <ConfirmDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            title="Delete this project?"
            description="All tasks, milestones and comments in this project will be permanently deleted. This can't be undone."
            confirmText={project.name.length <= 40 ? project.name : "DELETE"}
            confirmLabel="Delete project"
            destructive
            onConfirm={async () => {
              const res = await deleteProjectAction(workspaceId, project.id);
              if (res && !res.ok) toast.error(res.error);
            }}
          />
        </>
      )}
    </div>
  );
}
