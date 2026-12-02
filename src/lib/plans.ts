// Single source of truth for plan identities, prices and limits.
// The database enforces AI credits with the same numbers (see the ai_credits
// migration); a unit test keeps the two in sync. No payment system exists.

export type PlanId = "pijar" | "rakit" | "orbit";

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** Rupiah per workspace per month. Paid prices are planned, not purchasable. */
  price: number;
  available: boolean;
  limits: { members: number; activeProjects: number | null; storageMb: number; aiCredits: number };
  features: string[];
}

export const DEFAULT_PLAN: PlanId = "pijar";

export const PLANS: Record<PlanId, Plan> = {
  pijar: {
    id: "pijar",
    name: "PIJAR",
    tagline: "Every big thing starts somewhere.",
    price: 0,
    available: true,
    limits: { members: 5, activeProjects: 1, storageMb: 500, aiCredits: 60 },
    features: [
      "1 workspace",
      "Up to 5 members",
      "1 active competition project",
      "500 MB file storage",
      "60 AI credits per workspace per month",
      "Team chat",
      "Kanban task management",
      "Project milestones",
      "Competition deliverables",
      "Submission tracking",
      "Basic AI Companion",
      "AI Mission Control within available credits",
    ],
  },
  rakit: {
    id: "rakit",
    name: "RAKIT",
    tagline: "Build momentum together.",
    price: 39_000,
    available: false,
    limits: { members: 8, activeProjects: 5, storageMb: 5 * 1024, aiCredits: 300 },
    features: [
      "Up to 8 members",
      "Up to 5 active projects",
      "5 GB file storage",
      "300 AI credits per workspace per month",
      "AI Companion",
      "AI Mission Control",
      "Competition project templates",
      "Complete collaboration tools",
      "Resource Hub",
      "Deliverables and Submission Center",
      "Project insights",
    ],
  },
  orbit: {
    id: "orbit",
    name: "ORBIT",
    tagline: "More room for bigger missions.",
    price: 99_000,
    available: false,
    limits: { members: 15, activeProjects: null, storageMb: 20 * 1024, aiCredits: 1000 },
    features: [
      "Up to 15 members",
      "Unlimited active projects",
      "20 GB file storage",
      "1,000 AI credits per workspace per month",
      "AI Companion",
      "AI Mission Control",
      "Larger project context allowance",
      "Advanced project insights",
      "Complete collaboration tools",
      "Resource Hub",
      "Deliverables and Submission Center",
    ],
  },
};

export const PLAN_LIST: Plan[] = [PLANS.pijar, PLANS.rakit, PLANS.orbit];

export const planOf = (id: unknown): Plan => PLANS[id as PlanId] ?? PLANS[DEFAULT_PLAN];

export const formatRupiah = (value: number) => `Rp${value.toLocaleString("id-ID").replace(/\./g, ",")}`;
