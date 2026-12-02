import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { CalendarView } from "@/features/calendar/calendar-view";
import { isValidMonth, monthGrid } from "@/lib/calendar";
import { todayISO } from "@/lib/dates";
import { getCalendarEvents } from "@/lib/data/calendar";
import { listProjects } from "@/lib/data/projects";
import { getWorkspaceOr404 } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Competition Calendar" };

export default async function WorkspaceCalendarPage({
  params, searchParams,
}: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ m?: string }> }) {
  const { workspaceId } = await params;
  const { m } = await searchParams;
  await getWorkspaceOr404(workspaceId);
  const today = todayISO();
  const month = isValidMonth(m) ? m : today.slice(0, 7);
  const projects = (await listProjects(workspaceId)).filter((p) => p.status !== "archived");
  const { from, to } = monthGrid(month);
  const events = await getCalendarEvents({ workspaceId, projects, from, to });
  return (
    <PageContainer>
      <PageHeader title="Competition calendar" description="Every deadline across your competitions, in one place." />
      <Suspense>
        <CalendarView month={month} today={today} events={events} projects={projects.map((p) => ({ id: p.id, name: p.name, icon: p.icon }))} />
      </Suspense>
    </PageContainer>
  );
}
