// Single source of truth for plan identities, prices and limits.
// The database enforces members, active projects, storage and AI credits with
// the same numbers; a unit test keeps them in sync. No payment system exists.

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
    tagline: "Semua hal besar berawal dari satu percikan.",
    price: 0,
    available: true,
    limits: { members: 5, activeProjects: 1, storageMb: 500, aiCredits: 60 },
    features: [
      "Maksimal 5 anggota",
      "1 proyek kompetisi aktif",
      "Penyimpanan 500 MB",
      "60 kredit AI per ruang kerja per bulan",
      "Manajemen proyek inti dan Kanban",
      "Obrolan tim",
      "Milestone dan kalender",
      "Deliverable dan pelacakan pengumpulan",
      "AI Companion dan Mission Control sesuai kredit",
    ],
  },
  rakit: {
    id: "rakit",
    name: "RAKIT",
    tagline: "Bangun momentum bersama.",
    price: 39_000,
    available: false,
    limits: { members: 8, activeProjects: 5, storageMb: 5 * 1024, aiCredits: 300 },
    features: [
      "Maksimal 8 anggota",
      "5 proyek aktif",
      "Penyimpanan 5 GB",
      "300 kredit AI per ruang kerja per bulan",
      "Semua yang ada di PIJAR",
      "Kemampuan AI yang ditingkatkan (menyusul)",
      "Wawasan proyek lanjutan (menyusul)",
    ],
  },
  orbit: {
    id: "orbit",
    name: "ORBIT",
    tagline: "Ruang lebih luas untuk misi lebih besar.",
    price: 99_000,
    available: false,
    limits: { members: 15, activeProjects: null, storageMb: 20 * 1024, aiCredits: 1000 },
    features: [
      "Maksimal 15 anggota",
      "Proyek aktif tanpa batas",
      "Penyimpanan 20 GB",
      "1.000 kredit AI per ruang kerja per bulan",
      "Semua yang ada di PIJAR",
      "Konteks AI dua kali lebih besar",
      "Kecerdasan proyek lanjutan (menyusul)",
    ],
  },
};

export const PLAN_LIST: Plan[] = [PLANS.pijar, PLANS.rakit, PLANS.orbit];

export const planOf = (id: unknown): Plan => PLANS[id as PlanId] ?? PLANS[DEFAULT_PLAN];

export const formatRupiah = (value: number) => `Rp${value.toLocaleString("id-ID")}`;
