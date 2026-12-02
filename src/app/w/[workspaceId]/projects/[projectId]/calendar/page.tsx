import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/app-shell/page-header";
import { CalendarView } from "@/features/calendar/calendar-view";
import { isValidMonth, monthGrid } from "@/lib/calendar";
import { todayISO } from "@/lib/dates";
import { getCalendarEvents } from "@/lib/data/calendar";
import { getProjectOr404 } from "@/lib/data/projects";
import { getWorkspaceOr404 } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Calendar" };

export default async function ProjectCalendarPage({
  params, searchParams,
}: { params: Promise<{ workspaceId: string; projectId: string }>; searchParams: Promise<{ m?: string }> }) {
  const { workspaceId, projectId } = await params;
  const { m } = await searchParams;
  await getWorkspaceOr404(workspaceId);
  const project = await getProjectOr404(workspaceId, projectId);
  const today = todayISO();
  const month = isValidMonth(m) ? m : today.slice(0, 7);
  const { from, to } = monthGrid(month);
  const events = await getCalendarEvents({ workspaceId, projects: [project], from, to });
  return (
    <PageContainer>
      <Suspense>
        <CalendarView
          month={month}
          today={today}
          events={events}
          projects={[{ id: project.id, name: project.name, icon: project.icon }]}
          lockedProjectId={project.id}
          workspaceCalendarHref={`/w/${workspaceId}/calendar?m=${month}`}
        />
      </Suspense>
    </PageContainer>
  );
}
