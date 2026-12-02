"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { IconTile } from "@/components/ui/icon-picker";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip } from "@/components/ui/tooltip";
import type { ColorKey, Profile, WorkspaceWithRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { NotificationsProvider } from "@/features/notifications/use-notifications";
import { InstallApp } from "@/features/pwa/install-app";
import { COLLAB_NAV, MAIN_NAV, WORKSPACE_NAV, type NavItem } from "./nav-config";
import { UserMenu } from "./user-menu";
import { WorkspaceSwitcher } from "./workspace-switcher";
import { GlobalSearch } from "@/features/search/global-search";

export interface SidebarProject {
  id: string;
  name: string;
  icon: string;
  color: ColorKey;
}

interface ShellProps {
  workspaces: WorkspaceWithRole[];
  current: WorkspaceWithRole;
  projects: SidebarProject[];
  profile: Profile;
  openTaskCount: number;
  canCreateProject: boolean;
  defaultCollapsed: boolean;
  children: React.ReactNode;
}

function isActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  item, workspaceId, collapsed, badge, onNavigate,
}: { item: NavItem; workspaceId: string; collapsed: boolean; badge?: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  const href = item.href(workspaceId);
  const active = isActive(pathname, href, item.exact);
  const Icon = item.icon;
  return (
    <Tooltip content={item.label} side="right" disabled={!collapsed}>
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-semibold transition-colors",
          active ? "bg-card text-foreground shadow-soft ring-1 ring-border" : "text-foreground/65 hover:bg-muted hover:text-foreground",
          collapsed && "justify-center px-0",
        )}
      >
        <Icon className={cn("size-[18px] shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
        {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
        {!collapsed && badge ? (
          <span className="rounded-full bg-primary-soft px-1.5 text-[11px] font-bold tabular-nums text-primary">{badge}</span>
        ) : null}
        {collapsed && badge ? <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" /> : null}
      </Link>
    </Tooltip>
  );
}

function SectionLabel({ children, collapsed, action }: { children: React.ReactNode; collapsed: boolean; action?: React.ReactNode }) {
  if (collapsed) return <div className="mx-3 my-3 h-px bg-sidebar-border" />;
  return (
    <div className="mt-5 mb-1.5 flex items-center justify-between px-2.5">
      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80">{children}</span>
      {action}
    </div>
  );
}

function SidebarBody({
  workspaces, current, projects, profile, openTaskCount, canCreateProject, collapsed, onNavigate,
}: Omit<ShellProps, "children" | "defaultCollapsed"> & { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col">
      <div className={cn("px-3 pt-3", collapsed && "px-2")}>
        <WorkspaceSwitcher workspaces={workspaces} current={current} collapsed={collapsed} />
      </div>
      <div className={cn("px-3 pt-2", collapsed && "px-2")}>
        <GlobalSearch workspaceId={current.id} compact={collapsed} />
      </div>

      <nav aria-label="Utama" className={cn("scrollbar-thin flex-1 overflow-y-auto px-3 pb-4", collapsed && "px-2")}>
        <SectionLabel collapsed={collapsed}>Utama</SectionLabel>
        <div className="flex flex-col gap-0.5">
          {MAIN_NAV.map((item) => (
            <NavLink
              key={item.label}
              item={item}
              workspaceId={current.id}
              collapsed={collapsed}
              badge={item.label === "Tugas Saya" ? openTaskCount : undefined}
              onNavigate={onNavigate}
            />
          ))}
        </div>

        <SectionLabel
          collapsed={collapsed}
          action={
            canCreateProject ? (
              <Tooltip content="Proyek baru">
                <Link
                  href={`/w/${current.id}/projects?new=1`}
                  onClick={onNavigate}
                  className="rounded-md p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  aria-label="Proyek baru"
                >
                  <Plus className="size-3.5" />
                </Link>
              </Tooltip>
            ) : undefined
          }
        >
          Kompetisi
        </SectionLabel>
        <div className="flex flex-col gap-0.5">
          {projects.length === 0 && !collapsed && (
            <p className="px-2.5 py-1 text-[13px] text-muted-foreground">Belum ada proyek aktif</p>
          )}
          {projects.map((p) => {
            const href = `/w/${current.id}/projects/${p.id}`;
            const active = isActive(pathname, href);
            return (
              <Tooltip key={p.id} content={p.name} side="right" disabled={!collapsed}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm font-medium transition-colors",
                    active ? "bg-card text-foreground shadow-soft ring-1 ring-border" : "text-foreground/70 hover:bg-muted hover:text-foreground",
                    collapsed && "justify-center px-0",
                  )}
                >
                  <IconTile icon={p.icon} color={p.color} size="sm" className="size-6 rounded-md text-xs" />
                  {!collapsed && <span className="truncate">{p.name}</span>}
                </Link>
              </Tooltip>
            );
          })}
        </div>

        <SectionLabel collapsed={collapsed}>Kolaborasi</SectionLabel>
        <div className="flex flex-col gap-0.5">
          {COLLAB_NAV.map((item) => (
            <NavLink key={item.label} item={item} workspaceId={current.id} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </div>

        <SectionLabel collapsed={collapsed}>Ruang Kerja</SectionLabel>
        <div className="flex flex-col gap-0.5">
          {WORKSPACE_NAV.map((item) => (
            <NavLink key={item.label} item={item} workspaceId={current.id} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </div>
      </nav>

      <div className={cn("border-t border-sidebar-border p-3", collapsed && "p-2")}>
        <InstallApp variant="sidebar" collapsed={collapsed} />
        <UserMenu profile={profile} workspaceId={current.id} collapsed={collapsed} />
      </div>
    </div>
  );
}

export function AppShell(props: ShellProps) {
  const { defaultCollapsed, children, ...rest } = props;
  const [collapsed, setCollapsed] = React.useState(defaultCollapsed);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const pathname = usePathname();

  React.useEffect(() => {
    const saved = rest.profile.preferences?.theme;
    const match = document.cookie.match(/(?:^|; )app_theme=(light|dark|system)/);
    const theme = saved ?? match?.[1] ?? "light";
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.dataset.theme = theme;
    };
    document.cookie = `app_theme=${theme}; path=/; max-age=31536000; samesite=lax`;
    apply();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [rest.profile.preferences?.theme]);

  React.useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `sidebar_collapsed=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <NotificationsProvider userId={rest.profile.id}>
    <div className="flex min-h-dvh">
      {/* Desktop / tablet sidebar */}
      <div className="hidden shrink-0 border-r border-sidebar-border bg-sidebar md:block">
      <aside
        className={cn(
          "sticky top-0 flex h-dvh flex-col transition-[width] duration-200",
          collapsed ? "w-[68px]" : "w-[264px]",
        )}
      >
        <div className={cn("flex h-14 items-center justify-between gap-1 px-4", collapsed && "flex-col justify-center gap-2 px-0 h-auto py-3")}>
          <Link href="/dashboard" aria-label="Beranda" className={cn(!collapsed && "mr-auto")}>{collapsed ? <LogoMark className="size-7" /> : <Logo />}</Link>
          <NotificationBell workspaceId={rest.current.id} />
          {!collapsed && (
            <button onClick={toggle} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Ciutkan menu samping">
              <PanelLeftClose className="size-4" />
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1">
          <SidebarBody {...rest} collapsed={collapsed} />
        </div>
        {collapsed && (
          <button onClick={toggle} className="mx-auto mb-3 rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Lebarkan menu samping">
            <PanelLeftOpen className="size-4" />
          </button>
        )}
      </aside>
      </div>

      {/* Mobile top bar + drawer */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur md:hidden">
          <button onClick={() => setMobileOpen(true)} className="-ml-1.5 rounded-lg p-1.5 hover:bg-muted" aria-label="Buka navigasi">
            <Menu className="size-5" />
          </button>
          <Link href="/dashboard" aria-label="Beranda"><Logo /></Link>
          <span className="ml-auto min-w-0 truncate text-xs font-semibold text-muted-foreground">{rest.current.icon} {rest.current.name}</span>
          <NotificationBell workspaceId={rest.current.id} className="-mr-1.5" />
        </header>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="bg-sidebar p-0" aria-describedby={undefined}>
            <SheetTitle className="sr-only">Navigasi</SheetTitle>
            <div className="flex h-14 items-center px-4"><Logo /></div>
            <div className="min-h-0 flex-1">
              <SidebarBody {...rest} collapsed={false} onNavigate={() => setMobileOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>

        <main id="main" className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
    </NotificationsProvider>
  );
}
