import { Activity, BookOpen, Bot, FolderKanban, LayoutDashboard, ListChecks, MessagesSquare, Settings, Sparkles, Users, type LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: (workspaceId: string) => string;
  icon: LucideIcon;
  /** Exact match only (for the overview root). */
  exact?: boolean;
}

export const MAIN_NAV: NavItem[] = [
  { label: "Ringkasan", href: (w) => `/w/${w}`, icon: LayoutDashboard, exact: true },
  { label: "AI Companion", href: (w) => `/w/${w}/companion`, icon: Bot },
  { label: "Mission Control", href: (w) => `/w/${w}/mission-control`, icon: Sparkles },
  { label: "Tugas Saya", href: (w) => `/w/${w}/my-tasks`, icon: ListChecks },
  { label: "Proyek", href: (w) => `/w/${w}/projects`, icon: FolderKanban, exact: true },
];

export const COLLAB_NAV: NavItem[] = [
  { label: "Obrolan Tim", href: (w) => `/w/${w}/chat`, icon: MessagesSquare },
  { label: "Aktivitas", href: (w) => `/w/${w}/activity`, icon: Activity },
];

export const WORKSPACE_NAV: NavItem[] = [
  { label: "Anggota", href: (w) => `/w/${w}/members`, icon: Users },
  { label: "Panduan", href: () => "/panduan", icon: BookOpen },
  { label: "Pengaturan", href: (w) => `/w/${w}/settings`, icon: Settings },
];
