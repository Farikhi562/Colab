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
    name: "Kompetisi Business Plan",
    emoji: "💼",
    category: "Business Plan",
    blurb: "Dari validasi masalah sampai business plan siap pitching.",
    stages: [
      { name: "Validasi masalah", offsetDays: -35, tasks: [{ title: "Wawancarai 5–10 calon pelanggan", priority: "high" }, { title: "Rangkum masalah & kesulitan pelanggan" }] },
      { name: "Riset pasar selesai", offsetDays: -28, tasks: [{ title: "Perkirakan TAM / SAM / SOM" }, { title: "Analisis 3–5 pesaing" }] },
      { name: "Model bisnis final", offsetDays: -21, tasks: [{ title: "Isi Business Model Canvas" }, { title: "Tentukan harga & sumber pendapatan" }] },
      { name: "Keuangan siap", offsetDays: -14, tasks: [{ title: "Susun proyeksi keuangan 3 tahun", priority: "high" }, { title: "Hitung titik impas" }] },
      { name: "Dokumen & pitching final", offsetDays: -5, tasks: [{ title: "Tulis dokumen business plan", priority: "high" }, { title: "Desain pitch deck" }, { title: "Latihan pitching" }] },
      { name: "Pengumpulan akhir", offsetDays: 0, tasks: [{ title: "Cek akhir & ekspor PDF", priority: "high" }] },
    ],
    deliverables: [
      { title: "Ringkasan Eksekutif", offsetDays: -7 },
      { title: "Riset Pasar", offsetDays: -21 },
      { title: "Model Bisnis", offsetDays: -14 },
      { title: "Proyeksi Keuangan", offsetDays: -10 },
      { title: "Dokumen Business Plan", offsetDays: -2 },
      { title: "Pitch Deck", offsetDays: -2 },
    ],
  },
  {
    id: "uiux",
    name: "Kompetisi Desain UI/UX",
    emoji: "🎨",
    category: "UI/UX Design",
    blurb: "Desain berbasis riset, dari persona sampai prototipe hi-fi.",
    stages: [
      { name: "Riset masalah", offsetDays: -28, tasks: [{ title: "Wawancara / survei pengguna", priority: "high" }, { title: "Rangkum temuan (affinity map)" }] },
      { name: "Definisikan", offsetDays: -21, tasks: [{ title: "Buat persona pengguna" }, { title: "Petakan user journey & alur" }] },
      { name: "Wireframes", offsetDays: -14, tasks: [{ title: "Sketsa wireframe low-fi" }, { title: "Uji kegunaan wireframe" }] },
      { name: "Prototipe hi-fi", offsetDays: -6, tasks: [{ title: "Susun design system / UI kit" }, { title: "Buat prototipe high-fidelity", priority: "high" }] },
      { name: "Pengumpulan akhir", offsetDays: 0, tasks: [{ title: "Siapkan presentasi desain", priority: "high" }] },
    ],
    deliverables: [
      { title: "Riset Masalah", offsetDays: -21 },
      { title: "Persona Pengguna", offsetDays: -18 },
      { title: "Alur Pengguna", offsetDays: -15 },
      { title: "Wireframe", offsetDays: -10 },
      { title: "Prototipe High-Fidelity", offsetDays: -3 },
      { title: "Presentasi Desain", offsetDays: -1 },
    ],
  },
  {
    id: "hackathon",
    name: "Hackathon / Pengembangan Perangkat Lunak",
    emoji: "💻",
    category: "Hackathon",
    blurb: "Tentukan lingkup cepat, bangun intinya, demo dengan percaya diri.",
    stages: [
      { name: "Masalah & lingkup ditetapkan", offsetDays: -14, tasks: [{ title: "Tentukan masalah & target pengguna", priority: "high" }, { title: "Sepakati lingkup MVP" }] },
      { name: "Arsitektur siap", offsetDays: -10, tasks: [{ title: "Rancang arsitektur sistem" }, { title: "Siapkan repo, CI & lingkungan" }] },
      { name: "Fitur inti jadi", offsetDays: -4, tasks: [{ title: "Bangun fitur inti #1", priority: "high" }, { title: "Bangun fitur inti #2" }, { title: "Integrasi & uji menyeluruh" }] },
      { name: "Demo siap", offsetDays: -1, tasks: [{ title: "Rekam video demo produk" }, { title: "Siapkan presentasi final" }] },
      { name: "Pengumpulan akhir", offsetDays: 0, tasks: [{ title: "Kumpulkan repo, demo & slide", priority: "high" }] },
    ],
    deliverables: [
      { title: "Definisi Masalah", offsetDays: -12 },
      { title: "Arsitektur Sistem", offsetDays: -9 },
      { title: "Kode Sumber", offsetDays: -1 },
      { title: "Prototipe Berjalan", offsetDays: -1 },
      { title: "Demo Produk", offsetDays: -1 },
      { title: "Presentasi Final", offsetDays: 0 },
    ],
  },
  {
    id: "scientific-writing",
    name: "Karya Tulis Ilmiah / Riset",
    emoji: "🔬",
    category: "Scientific Writing",
    blurb: "Dari tinjauan pustaka sampai makalah rapi dengan sitasi.",
    stages: [
      { name: "Tinjauan pustaka", offsetDays: -35, tasks: [{ title: "Kumpulkan 15+ makalah relevan", priority: "high" }, { title: "Tulis catatan tinjauan pustaka" }] },
      { name: "Metodologi disetujui", offsetDays: -25, tasks: [{ title: "Tentukan metodologi penelitian" }, { title: "Siapkan instrumen / dataset" }] },
      { name: "Temuan dianalisis", offsetDays: -12, tasks: [{ title: "Kumpulkan & analisis data", priority: "high" }, { title: "Tulis hasil & pembahasan" }] },
      { name: "Makalah final", offsetDays: -3, tasks: [{ title: "Tulis abstrak & kesimpulan" }, { title: "Rapikan daftar pustaka (APA/IEEE)" }, { title: "Cek plagiarisme & baca ulang", priority: "high" }] },
      { name: "Pengumpulan akhir", offsetDays: 0, tasks: [{ title: "Kumpulkan makalah final" }] },
    ],
    deliverables: [
      { title: "Tinjauan Pustaka", offsetDays: -28 },
      { title: "Metodologi Penelitian", offsetDays: -20 },
      { title: "Temuan Penelitian", offsetDays: -10 },
      { title: "Makalah Final", offsetDays: -1 },
      { title: "Daftar Pustaka", offsetDays: -1 },
    ],
  },
  {
    id: "general",
    name: "Proyek Kompetisi Umum",
    emoji: "🏆",
    category: "Other",
    blurb: "Rencana sederhana yang cocok untuk kebanyakan kompetisi.",
    stages: [
      { name: "Pendaftaran kompetisi", offsetDays: -30, tasks: [{ title: "Baca buku panduan & aturan", priority: "high" }, { title: "Daftarkan tim" }] },
      { name: "Ide & rencana", offsetDays: -21, tasks: [{ title: "Cari ide & pilih satu" }, { title: "Bagi peran & tanggung jawab" }] },
      { name: "Pekerjaan utama selesai", offsetDays: -7, tasks: [{ title: "Kerjakan deliverable utama", priority: "high" }] },
      { name: "Pengumpulan akhir", offsetDays: 0, tasks: [{ title: "Cek akhir & kumpulkan", priority: "high" }] },
    ],
    deliverables: [
      { title: "Proposal", offsetDays: -14 },
      { title: "Deliverable Utama", offsetDays: -2 },
      { title: "Presentasi", offsetDays: -1 },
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
