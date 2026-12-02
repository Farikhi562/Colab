// Project templates: plain, versioned configuration (no database storage).
// Each template is only a starting point: every item is optional and editable
// in the "New project" flow before anything is created.
import type { TaskPriority } from "./types";

export interface TemplateTask {
  title: string;
  priority?: TaskPriority;
}
export interface TemplateStage {
  /** Stage name, created as a milestone. */
  name: string;
  /** Milestone due date, in days relative to the submission deadline (negative = before). */
  offsetDays: number;
  tasks: TemplateTask[];
}
export interface TemplateDeliverable {
  title: string;
  description?: string;
  offsetDays: number;
}
export interface ProjectTemplate {
  id: string;
  name: string;
  emoji: string;
  category: string;
  blurb: string;
  stages: TemplateStage[];
  deliverables: TemplateDeliverable[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: "business-plan",
    name: "Business Plan Competition",
    emoji: "💼",
    category: "Business Plan",
    blurb: "From problem validation to a pitch-ready business plan.",
    stages: [
      { name: "Problem validation", offsetDays: -35, tasks: [{ title: "Interview 5–10 potential customers", priority: "high" }, { title: "Summarise problem & customer pain points" }] },
      { name: "Market research completed", offsetDays: -28, tasks: [{ title: "Estimate TAM / SAM / SOM" }, { title: "Analyse 3–5 competitors" }] },
      { name: "Business model finalized", offsetDays: -21, tasks: [{ title: "Fill in the Business Model Canvas" }, { title: "Define pricing & revenue streams" }] },
      { name: "Financials ready", offsetDays: -14, tasks: [{ title: "Build 3-year financial projection", priority: "high" }, { title: "Calculate break-even point" }] },
      { name: "Document & pitch finalized", offsetDays: -5, tasks: [{ title: "Write business plan document", priority: "high" }, { title: "Design pitch deck" }, { title: "Rehearse the pitch" }] },
      { name: "Final submission", offsetDays: 0, tasks: [{ title: "Final proofread & export PDFs", priority: "high" }] },
    ],
    deliverables: [
      { title: "Executive Summary", offsetDays: -7 },
      { title: "Market Research", offsetDays: -21 },
      { title: "Business Model", offsetDays: -14 },
      { title: "Financial Projection", offsetDays: -10 },
      { title: "Business Plan Document", offsetDays: -2 },
      { title: "Pitch Deck", offsetDays: -2 },
    ],
  },
  {
    id: "uiux",
    name: "UI/UX Design Competition",
    emoji: "🎨",
    category: "UI/UX Design",
    blurb: "Research-driven design, from personas to a hi-fi prototype.",
    stages: [
      { name: "Problem research", offsetDays: -28, tasks: [{ title: "Run user interviews / survey", priority: "high" }, { title: "Synthesise insights (affinity map)" }] },
      { name: "Define", offsetDays: -21, tasks: [{ title: "Create user personas" }, { title: "Map user journeys & flows" }] },
      { name: "Wireframes", offsetDays: -14, tasks: [{ title: "Sketch low-fi wireframes" }, { title: "Usability test the wireframes" }] },
      { name: "Hi-fi prototype", offsetDays: -6, tasks: [{ title: "Build design system / UI kit" }, { title: "Create high-fidelity prototype", priority: "high" }] },
      { name: "Final submission", offsetDays: 0, tasks: [{ title: "Prepare design presentation", priority: "high" }] },
    ],
    deliverables: [
      { title: "Problem Research", offsetDays: -21 },
      { title: "User Persona", offsetDays: -18 },
      { title: "User Flow", offsetDays: -15 },
      { title: "Wireframe", offsetDays: -10 },
      { title: "High-Fidelity Prototype", offsetDays: -3 },
      { title: "Design Presentation", offsetDays: -1 },
    ],
  },
  {
    id: "hackathon",
    name: "Hackathon / Software Development",
    emoji: "💻",
    category: "Hackathon",
    blurb: "Scope fast, build the core, demo with confidence.",
    stages: [
      { name: "Problem & scope defined", offsetDays: -14, tasks: [{ title: "Define the problem & target users", priority: "high" }, { title: "Agree on MVP scope" }] },
      { name: "Architecture ready", offsetDays: -10, tasks: [{ title: "Design system architecture" }, { title: "Set up repo, CI & environments" }] },
      { name: "Core features built", offsetDays: -4, tasks: [{ title: "Build core feature #1", priority: "high" }, { title: "Build core feature #2" }, { title: "Integrate & test end-to-end" }] },
      { name: "Demo ready", offsetDays: -1, tasks: [{ title: "Record product demo video" }, { title: "Prepare final presentation" }] },
      { name: "Final submission", offsetDays: 0, tasks: [{ title: "Submit repo, demo & slides", priority: "high" }] },
    ],
    deliverables: [
      { title: "Problem Definition", offsetDays: -12 },
      { title: "System Architecture", offsetDays: -9 },
      { title: "Source Code", offsetDays: -1 },
      { title: "Working Prototype", offsetDays: -1 },
      { title: "Product Demo", offsetDays: -1 },
      { title: "Final Presentation", offsetDays: 0 },
    ],
  },
  {
    id: "scientific-writing",
    name: "Scientific Writing / Research",
    emoji: "🔬",
    category: "Scientific Writing",
    blurb: "Literature review to a polished, well-cited paper.",
    stages: [
      { name: "Literature review", offsetDays: -35, tasks: [{ title: "Collect 15+ relevant papers", priority: "high" }, { title: "Write literature review notes" }] },
      { name: "Methodology approved", offsetDays: -25, tasks: [{ title: "Define research methodology" }, { title: "Prepare instruments / dataset" }] },
      { name: "Findings analysed", offsetDays: -12, tasks: [{ title: "Collect & analyse data", priority: "high" }, { title: "Draft results & discussion" }] },
      { name: "Paper finalized", offsetDays: -3, tasks: [{ title: "Write abstract & conclusion" }, { title: "Format references (APA/IEEE)" }, { title: "Plagiarism check & proofread", priority: "high" }] },
      { name: "Final submission", offsetDays: 0, tasks: [{ title: "Submit final paper" }] },
    ],
    deliverables: [
      { title: "Literature Review", offsetDays: -28 },
      { title: "Research Methodology", offsetDays: -20 },
      { title: "Research Findings", offsetDays: -10 },
      { title: "Final Paper", offsetDays: -1 },
      { title: "References", offsetDays: -1 },
    ],
  },
  {
    id: "general",
    name: "General Competition Project",
    emoji: "🏆",
    category: "Other",
    blurb: "A simple plan that fits most competitions.",
    stages: [
      { name: "Competition registration", offsetDays: -30, tasks: [{ title: "Read the guidebook & rules", priority: "high" }, { title: "Register the team" }] },
      { name: "Idea & plan", offsetDays: -21, tasks: [{ title: "Brainstorm & pick an idea" }, { title: "Split roles & responsibilities" }] },
      { name: "Main work done", offsetDays: -7, tasks: [{ title: "Produce the main deliverable", priority: "high" }] },
      { name: "Final submission", offsetDays: 0, tasks: [{ title: "Final review & submit", priority: "high" }] },
    ],
    deliverables: [
      { title: "Proposal", offsetDays: -14 },
      { title: "Main Deliverable", offsetDays: -2 },
      { title: "Presentation", offsetDays: -1 },
    ],
  },
];

export function getTemplate(id: string | null | undefined) {
  return PROJECT_TEMPLATES.find((t) => t.id === id) ?? null;
}

/** Suggestions for the "add deliverable" dialog, matched loosely on project category. */
export function deliverableSuggestions(category: string | null | undefined) {
  const c = (category ?? "").toLowerCase();
  const t =
    PROJECT_TEMPLATES.find((x) => c && (c.includes(x.category.toLowerCase()) || x.category.toLowerCase().includes(c.split(/[ /]/)[0] ?? "-"))) ??
    PROJECT_TEMPLATES.find((x) => x.id === "general")!;
  return t.deliverables.map((d) => d.title);
}

/** YYYY-MM-DD of (date + days); works on plain calendar dates. */
export function shiftDate(dateOnly: string, days: number) {
  const [y, m, d] = dateOnly.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}
