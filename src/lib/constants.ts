import type { ColorKey, DeliverableStatus, MilestoneStatus, ResourceCategory, ProjectStatus, TaskPriority, TaskStatus, WorkspaceRole } from "./types";

export const COLORS: Record<ColorKey, { label: string; bg: string; fg: string; ring: string; solid: string }> = {
  violet: { label: "Lavender", bg: "bg-violet-100", fg: "text-violet-700", ring: "ring-violet-200", solid: "bg-violet-500" },
  blue: { label: "Langit", bg: "bg-sky-100", fg: "text-sky-700", ring: "ring-sky-200", solid: "bg-sky-500" },
  mint: { label: "Mint", bg: "bg-emerald-100", fg: "text-emerald-700", ring: "ring-emerald-200", solid: "bg-emerald-500" },
  peach: { label: "Persik", bg: "bg-orange-100", fg: "text-orange-700", ring: "ring-orange-200", solid: "bg-orange-400" },
  pink: { label: "Permen Karet", bg: "bg-pink-100", fg: "text-pink-700", ring: "ring-pink-200", solid: "bg-pink-400" },
  amber: { label: "Cerah", bg: "bg-amber-100", fg: "text-amber-700", ring: "ring-amber-200", solid: "bg-amber-400" },
  slate: { label: "Grafit", bg: "bg-slate-100", fg: "text-slate-700", ring: "ring-slate-200", solid: "bg-slate-500" },
};
export const COLOR_KEYS = Object.keys(COLORS) as ColorKey[];

export const WORKSPACE_ICONS = ["🚀", "⚡", "🔥", "🌱", "🎯", "🧠", "💡", "🛰️", "🦄", "🐙", "🌈", "🍀", "🎨", "🧪", "📚", "🏔️"];
export const PROJECT_ICONS = ["🏆", "💼", "💻", "🎨", "🔬", "📊", "📝", "🤖", "🧩", "📱", "🌍", "⚙️", "🎤", "📈", "🧬", "🛠️"];

export const COMPETITION_CATEGORIES = [
  "Business Plan",
  "Hackathon",
  "UI/UX Design",
  "Scientific Writing",
  "Research",
  "Innovation",
  "Data Science",
  "Software Development",
  "Other",
];

export const ROLE_LABEL: Record<WorkspaceRole, string> = { owner: "Pemilik", admin: "Admin", member: "Anggota" };
export const ROLE_DESCRIPTION: Record<WorkspaceRole, string> = {
  owner: "Kendali penuh, termasuk pengaturan dan anggota",
  admin: "Mengelola anggota, undangan, dan proyek",
  member: "Mengerjakan tugas dan ikut diskusi",
};

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; className: string; dot: string }> = {
  planning: { label: "Perencanaan", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  active: { label: "Aktif", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
  submitted: { label: "Terkumpul", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  completed: { label: "Selesai", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  archived: { label: "Diarsipkan", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
};
export const PROJECT_STATUS_KEYS = Object.keys(PROJECT_STATUS) as ProjectStatus[];

export const TASK_STATUS: Record<TaskStatus, { label: string; short: string; dot: string; tint: string }> = {
  todo: { label: "Belum Dikerjakan", short: "Belum Dikerjakan", dot: "bg-slate-400", tint: "bg-slate-50" },
  in_progress: { label: "Dikerjakan", short: "Dikerjakan", dot: "bg-violet-500", tint: "bg-violet-50/60" },
  done: { label: "Selesai", short: "Selesai", dot: "bg-emerald-500", tint: "bg-emerald-50/60" },
};
export const TASK_STATUS_KEYS = Object.keys(TASK_STATUS) as TaskStatus[];

export const TASK_PRIORITY: Record<TaskPriority, { label: string; className: string; weight: number }> = {
  high: { label: "Tinggi", className: "bg-rose-50 text-rose-700 ring-rose-200", weight: 3 },
  medium: { label: "Sedang", className: "bg-amber-50 text-amber-700 ring-amber-200", weight: 2 },
  low: { label: "Rendah", className: "bg-slate-50 text-slate-600 ring-slate-200", weight: 1 },
};
export const TASK_PRIORITY_KEYS: TaskPriority[] = ["low", "medium", "high"];

export const MILESTONE_STATUS: Record<MilestoneStatus, { label: string; className: string }> = {
  pending: { label: "Mendatang", className: "bg-slate-100 text-slate-600 ring-slate-200" },
  in_progress: { label: "Dikerjakan", className: "bg-violet-50 text-violet-700 ring-violet-200" },
  completed: { label: "Selesai", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};
export const MILESTONE_STATUS_KEYS = Object.keys(MILESTONE_STATUS) as MilestoneStatus[];

export const MILESTONE_SUGGESTIONS = [
  "Pendaftaran kompetisi",
  "Riset selesai",
  "Validasi masalah",
  "Proposal rampung",
  "Prototipe selesai",
  "Presentasi final",
  "Pengumpulan akhir",
];

export const APP_NAME = "Kolab";
export const APP_TAGLINE = "Ruang kerja kompetisi untuk tim mahasiswa";

// ─── P05 ───────────────────────────────────────────────────────────────────

export const RESOURCE_CATEGORY: Record<ResourceCategory, { label: string; className: string }> = {
  research: { label: "Research", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  documents: { label: "Dokumen", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  proposal: { label: "Proposal", className: "bg-violet-50 text-violet-700 ring-violet-200" },
  design: { label: "Desain", className: "bg-pink-50 text-pink-700 ring-pink-200" },
  prototype: { label: "Prototipe", className: "bg-orange-50 text-orange-700 ring-orange-200" },
  presentation: { label: "Presentasi", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  submission: { label: "Pengumpulan", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  other: { label: "Other", className: "bg-slate-50 text-slate-600 ring-slate-200" },
};
export const RESOURCE_CATEGORY_KEYS = Object.keys(RESOURCE_CATEGORY) as ResourceCategory[];

export const DELIVERABLE_STATUS: Record<DeliverableStatus, { label: string; className: string; dot: string; bar: string }> = {
  not_started: { label: "Belum dimulai", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400", bar: "bg-slate-300" },
  in_progress: { label: "Dikerjakan", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500", bar: "bg-violet-400" },
  in_review: { label: "Ditinjau", className: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500", bar: "bg-amber-400" },
  approved: { label: "Disetujui", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500", bar: "bg-sky-400" },
  submitted: { label: "Terkumpul", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", bar: "bg-emerald-500" },
};
export const DELIVERABLE_STATUS_KEYS = Object.keys(DELIVERABLE_STATUS) as DeliverableStatus[];
