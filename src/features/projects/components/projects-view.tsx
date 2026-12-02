"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import type { ProgressStats } from "@/lib/progress";
import type { Project } from "@/lib/types";
import { ProjectCard } from "./project-card";
import { ProjectFormDialog } from "./project-form-dialog";

type Filter = "current" | "done" | "archived" | "all";

export function ProjectsView({
  workspaceId, projects, stats, canCreate,
}: { workspaceId: string; projects: Project[]; stats: Record<string, ProgressStats>; canCreate: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<Filter>("current");
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    if (searchParams.get("new") === "1" && canCreate) {
      setOpen(true);
      router.replace(pathname);
    }
  }, [searchParams, canCreate, router, pathname]);

  const groups: Record<Filter, (p: Project) => boolean> = {
    current: (p) => ["planning", "active", "submitted"].includes(p.status),
    done: (p) => p.status === "completed",
    archived: (p) => p.status === "archived",
    all: () => true,
  };
  const q = query.trim().toLowerCase();
  const visible = projects.filter(
    (p) => groups[filter](p) && (!q || [p.name, p.competition_name, p.category, p.organizer].some((v) => v?.toLowerCase().includes(q))),
  );

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented
          ariaLabel="Filter projects"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "current", label: "In progress", count: projects.filter(groups.current).length },
            { value: "done", label: "Completed", count: projects.filter(groups.done).length },
            { value: "archived", label: "Archived", count: projects.filter(groups.archived).length },
            { value: "all", label: "All", count: projects.length },
          ]}
        />
        <div className="relative sm:ml-auto sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search projects…" className="h-9 pl-9" aria-label="Search projects" />
        </div>
        {canCreate && (
          <Button onClick={() => setOpen(true)}>
            <Plus /> New project
          </Button>
        )}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          emoji="🏁"
          title="Belum ada project? Yuk, buat yang pertama."
          description={canCreate ? "One project per competition. Add deadlines, milestones, and tasks for your team." : "Only owners and admins can create projects. Ask them to set one up!"}
          action={canCreate && <Button onClick={() => setOpen(true)}><Plus /> Create project</Button>}
        />
      ) : visible.length === 0 ? (
        <EmptyState compact emoji="🔍" title="No projects here" description="Try another filter or search term." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
            <ProjectCard key={p.id} project={p} stats={stats[p.id]!} href={`/w/${workspaceId}/projects/${p.id}`} />
          ))}
        </div>
      )}

      {canCreate && <ProjectFormDialog workspaceId={workspaceId} open={open} onOpenChange={setOpen} />}
    </>
  );
}
