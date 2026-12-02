import type { ColorKey, DeliverableStatus, MilestoneStatus, ResourceCategory, ProjectStatus, TaskPriority, TaskStatus, WorkspaceRole } from "./types";

export const COLORS: Record<ColorKey, { label: string; bg: string; fg: string; ring: string; solid: string }> = {
  violet: { label: "Lavender", bg: "bg-violet-100", fg: "text-violet-700", ring: "ring-violet-200", solid: "bg-violet-500" },
  blue: { label: "Sky", bg: "bg-sky-100", fg: "text-sky-700", ring: "ring-sky-200", solid: "bg-sky-500" },
  mint: { label: "Mint", bg: "bg-emerald-100", fg: "text-emerald-700", ring: "ring-emerald-200", solid: "bg-emerald-500" },
  peach: { label: "Peach", bg: "bg-orange-100", fg: "text-orange-700", ring: "ring-orange-200", solid: "bg-orange-400" },
  pink: { label: "Bubblegum", bg: "bg-pink-100", fg: "text-pink-700", ring: "ring-pink-200", solid: "bg-pink-400" },
  amber: { label: "Sunny", bg: "bg-amber-100", fg: "text-amber-700", ring: "ring-amber-200", solid: "bg-amber-400" },
  slate: { label: "Graphite", bg: "bg-slate-100", fg: "text-slate-700", ring: "ring-slate-200", solid: "bg-slate-500" },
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

export const ROLE_LABEL: Record<WorkspaceRole, string> = { owner: "Owner", admin: "Admin", member: "Member" };
export const ROLE_DESCRIPTION: Record<WorkspaceRole, string> = {
  owner: "Full control, including settings and members",
  admin: "Manage members, invites, and projects",
  member: "Work on tasks and join discussions",
};

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; className: string; dot: string }> = {
  planning: { label: "Planning", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  active: { label: "Active", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
  submitted: { label: "Submitted", className: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  completed: { label: "Completed", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  archived: { label: "Archived", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
};
export const PROJECT_STATUS_KEYS = Object.keys(PROJECT_STATUS) as ProjectStatus[];

export const TASK_STATUS: Record<TaskStatus, { label: string; short: string; dot: string; tint: string }> = {
  todo: { label: "To Do", short: "To Do", dot: "bg-slate-400", tint: "bg-slate-50" },
  in_progress: { label: "In Progress", short: "Doing", dot: "bg-violet-500", tint: "bg-violet-50/60" },
  done: { label: "Done", short: "Done", dot: "bg-emerald-500", tint: "bg-emerald-50/60" },
};
export const TASK_STATUS_KEYS = Object.keys(TASK_STATUS) as TaskStatus[];

export const TASK_PRIORITY: Record<TaskPriority, { label: string; className: string; weight: number }> = {
  high: { label: "High", className: "bg-rose-50 text-rose-700 ring-rose-200", weight: 3 },
  medium: { label: "Medium", className: "bg-amber-50 text-amber-700 ring-amber-200", weight: 2 },
  low: { label: "Low", className: "bg-slate-50 text-slate-600 ring-slate-200", weight: 1 },
};
export const TASK_PRIORITY_KEYS: TaskPriority[] = ["low", "medium", "high"];

export const MILESTONE_STATUS: Record<MilestoneStatus, { label: string; className: string }> = {
  pending: { label: "Upcoming", className: "bg-slate-100 text-slate-600 ring-slate-200" },
  in_progress: { label: "In progress", className: "bg-violet-50 text-violet-700 ring-violet-200" },
  completed: { label: "Completed", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};
export const MILESTONE_STATUS_KEYS = Object.keys(MILESTONE_STATUS) as MilestoneStatus[];

export const MILESTONE_SUGGESTIONS = [
  "Competition registration",
  "Research completed",
  "Problem validation",
  "Proposal finalized",
  "Prototype completed",
  "Presentation finalized",
  "Final submission",
];

export const APP_NAME = "Kolab";
export const APP_TAGLINE = "Competition workspace for student teams";

// ─── P05 ───────────────────────────────────────────────────────────────────

export const RESOURCE_CATEGORY: Record<ResourceCategory, { label: string; className: string }> = {
  research: { label: "Research", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  documents: { label: "Documents", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  proposal: { label: "Proposal", className: "bg-violet-50 text-violet-700 ring-violet-200" },
  design: { label: "Design", className: "bg-pink-50 text-pink-700 ring-pink-200" },
  prototype: { label: "Prototype", className: "bg-orange-50 text-orange-700 ring-orange-200" },
  presentation: { label: "Presentation", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  submission: { label: "Submission", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  other: { label: "Other", className: "bg-slate-50 text-slate-600 ring-slate-200" },
};
export const RESOURCE_CATEGORY_KEYS = Object.keys(RESOURCE_CATEGORY) as ResourceCategory[];

export const DELIVERABLE_STATUS: Record<DeliverableStatus, { label: string; className: string; dot: string; bar: string }> = {
  not_started: { label: "Not started", className: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400", bar: "bg-slate-300" },
  in_progress: { label: "In progress", className: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500", bar: "bg-violet-400" },
  in_review: { label: "In review", className: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500", bar: "bg-amber-400" },
  approved: { label: "Approved", className: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500", bar: "bg-sky-400" },
  submitted: { label: "Submitted", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", bar: "bg-emerald-500" },
};
export const DELIVERABLE_STATUS_KEYS = Object.keys(DELIVERABLE_STATUS) as DeliverableStatus[];
