import Link from "next/link";
import {
  ArrowRight, Bot, CalendarClock, FolderKanban, KanbanSquare, MessagesSquare, PackageCheck, Search, Send, Sparkles, Users,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/constants";
import { PLANS } from "@/lib/plans";
import { PricingCards } from "./pricing";
import { AiExample, BoardPreview, ChatPreview, SubmissionPreview } from "./previews";

const NAV = [["Fitur", "#fitur"], ["AI", "#ai"], ["Cara Kerja", "#cara-kerja"], ["Pricing", "#pricing"], ["FAQ", "#faq"]] as const;

const PROBLEMS = [
  ["💬", "Keputusan penting tenggelam di grup WhatsApp."],
  ["🤷", "Nggak jelas siapa ngerjain apa."],
  ["⏰", "Deadline baru diingat H-1."],
  ["🗂️", "File proposal tercecer di mana-mana."],
  ["😮‍💨", "Ketua tim susah memantau progres."],
];

const SOLUTION = [
  [Users, "Workspace", "Satu rumah untuk tim, dengan undangan anggota."],
  [FolderKanban, "Project", "Satu lomba, satu project, lengkap dengan milestone dan resource."],
  [MessagesSquare, "Team Chat", "Diskusi per project, pesan bisa langsung jadi task."],
  [KanbanSquare, "Task Board", "Kanban dengan PIC, prioritas, dan tenggat."],
  [PackageCheck, "Deliverables", "Pantau status tiap berkas yang wajib dikumpulkan."],
  [Send, "Submission Center", "Lihat kesiapan sebelum tombol submit ditekan."],
  [Sparkles, "AI Assistant", "AI Companion untukmu, AI Mission Control untuk tim."],
] as const;

const STEPS = [
  ["Buat workspace", "Daftar gratis, kasih nama tim."],
  ["Undang teman", "Bagikan link undangan ke anggota."],
  ["Atur project & task", "Mulai dari template atau dari nol."],
  ["Kerja bareng sampai submit", "Pantau progres, deadline, dan deliverable."],
];

const RESEARCH = [
  "Research source discovery", "Academic literature summarization", "Compare multiple research papers", "Evidence mapping",
  "Research gap exploration", "Structured research notes", "Citation assistance",
];

const FAQ: [string, string][] = [
  ["Apakah ada paket gratis?", `Ada. ${PLANS.pijar.name} gratis, Rp0 per workspace per bulan, dan bisa dipakai sekarang.`],
  ["Bagaimana kredit AI dihitung?", "1 permintaan AI yang kamu kirim dan berhasil dijawab = 1 kredit. Permintaan yang gagal tidak memotong kredit, jawaban dari cache tidak dihitung, dan AI tidak pernah jalan sendiri di belakang layar. Saat kamu bertanya, data yang relevan dikirim ke Google Gemini."],
  ["Apakah kredit AI dibagi antar anggota?", `Ya. Satu workspace punya satu kolam kredit bulanan untuk AI Companion dan AI Mission Control (${PLANS.pijar.limits.aiCredits} di ${PLANS.pijar.name}), reset tiap awal bulan waktu Jakarta.`],
  ["Bisa undang teman satu tim?", "Bisa. Buat link undangan dari menu Members atau saat onboarding."],
  ["Apakah pembayaran sudah tersedia?", `Belum. ${PLANS.rakit.name} dan ${PLANS.orbit.name} masih Coming Soon, dan kami tidak meminta data pembayaran apa pun.`],
  ["Bisa ganti paket nanti?", `Pergantian paket belum tersedia karena paket berbayar belum dibuka. Sekarang semua workspace memakai ${PLANS.pijar.name}.`],
  ["Apa itu SCOPE Research?", "Rencana AI Research Studio untuk mencari dan membandingkan sumber riset. Belum tersedia."],
];

function Heading({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="mx-auto mb-10 max-w-2xl text-center">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-pretty text-muted-foreground">{text}</p>}
    </div>
  );
}

const section = "scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24";
const wrap = "mx-auto w-full max-w-[1120px]";

export function Landing() {
  return (
    <div className="force-light min-h-dvh bg-background text-foreground [color-scheme:light]">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className={`${wrap} flex h-16 items-center gap-4 px-4`}>
          <Link href="/" aria-label={APP_NAME}><Logo /></Link>
          <nav aria-label="Halaman" className="ml-6 hidden gap-5 text-sm font-semibold text-foreground/70 md:flex">
            {NAV.map(([label, href]) => <a key={href} href={href} className="hover:text-primary">{label}</a>)}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <a href="#pricing" className="px-2 text-sm font-semibold md:hidden">Pricing</a>
            <Button asChild variant="ghost" size="sm"><Link href="/login">Masuk</Link></Button>
            <Button asChild size="sm"><Link href="/register">Mulai Gratis</Link></Button>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-sky-200/50 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -left-24 top-40 size-72 rounded-full bg-accent/60 blur-3xl" />
          <div className={`${wrap} relative grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]`}>
            <div className="animate-fade-up">
              <p className="mb-4 inline-block rounded-full border bg-card px-3 py-1 text-xs font-bold text-primary shadow-soft">Untuk mahasiswa & tim kompetisi</p>
              <h1 className="text-balance text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.4rem]">
                Lomba boleh kompetitif. Koordinasi tim <span className="text-primary">jangan bikin stres.</span>
              </h1>
              <p className="mt-5 max-w-xl text-pretty text-lg text-muted-foreground">
                Diskusi, task, deadline, resources, dan AI yang ikut mikir. Semua kebutuhan tim kompetisi dalam satu workspace.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg"><Link href="/register">Mulai Gratis <ArrowRight /></Link></Button>
                <Button asChild size="lg" variant="outline"><a href="#cara-kerja">Lihat Cara Kerja</a></Button>
              </div>
              <p className="mt-4 text-sm font-semibold text-muted-foreground">One workspace. One price. No per-seat fees.</p>
            </div>
            <div className="flex min-w-0 flex-col gap-3 animate-fade-up">
              <BoardPreview />
              <div className="grid gap-3 sm:grid-cols-2">
                <ChatPreview />
                <SubmissionPreview />
              </div>
            </div>
          </div>
        </section>

        <section className={`${section} bg-card`}>
          <div className={wrap}>
            <Heading eyebrow="Masalahnya" title="Too many tools. Too little coordination." text="Idenya sudah bagus. Yang sering bikin tumbang justru koordinasinya." />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {PROBLEMS.map(([emoji, text]) => (
                <li key={text} className="rounded-2xl border bg-background p-4 text-sm font-semibold">
                  <span className="mb-2 block text-2xl" aria-hidden>{emoji}</span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="fitur" className={section}>
          <div className={wrap}>
            <Heading eyebrow="Solusinya" title="Everything your competition team needs to move from idea to submission." text="Focus on the competition. Let your workspace handle the coordination." />
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {SOLUTION.map(([Icon, title, text]) => (
                <li key={title} className="rounded-2xl border bg-card p-5 shadow-soft transition hover:-translate-y-1 hover:shadow-lift">
                  <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-5" /></span>
                  <h3 className="mt-3 font-bold">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                </li>
              ))}
              <li className="flex flex-col justify-center rounded-2xl border border-dashed p-5">
                <CalendarClock className="size-5 text-primary" />
                <p className="mt-3 text-sm font-semibold">Plus kalender deadline, notifikasi, dan pencarian di seluruh workspace.</p>
              </li>
            </ul>
          </div>
        </section>

        <section id="ai" className={`${section} bg-card`}>
          <div className={wrap}>
            <Heading eyebrow="AI experience" title="Dua AI, dua tugas yang jelas." text="Keduanya hanya mengubah data setelah kamu setujui." />
            <div className="grid gap-4 lg:grid-cols-2">
              <article className="rounded-3xl border bg-background p-6">
                <h3 className="flex items-center gap-2 text-lg font-extrabold"><Bot className="size-5 text-primary" /> AI Companion</h3>
                <p className="mt-1 text-sm text-muted-foreground">Asisten pribadimu untuk planning, nulis, belajar, brainstorming, dan kerjaan harian.</p>
                <AiExample kind="companion" ask="Bantu aku siapin jawaban kalau juri nanya soal pembeda ide kita." answer={["Mulai dari masalah yang spesifik.", "Sebut satu alternatif yang ada, lalu bedanya.", "Tutup dengan bukti yang timmu punya."]} />
              </article>
              <article className="rounded-3xl border bg-background p-6">
                <h3 className="flex items-center gap-2 text-lg font-extrabold"><Sparkles className="size-5 text-primary" /> AI Mission Control</h3>
                <p className="mt-1 text-sm text-muted-foreground">Membaca data project: blocker, pembagian kerja, dan usulan rencana yang bisa dieksekusi.</p>
                <AiExample kind="mission" ask="Apa blocker terbesar kita?" answer={["Riset pengguna sudah lewat tenggat.", "Prototype belum punya PIC.", "Usulan: tentukan PIC hari ini."]} />
              </article>
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">Contoh percakapan untuk ilustrasi. Jawaban AI bisa berbeda dan perlu dicek.</p>
          </div>
        </section>

        <section id="cara-kerja" className={section}>
          <div className={wrap}>
            <Heading eyebrow="Cara kerja" title="Empat langkah sampai submit." />
            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="rounded-2xl border bg-card p-5 shadow-soft">
                  <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-extrabold text-primary-foreground">{i + 1}</span>
                  <h3 className="mt-3 font-bold">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="scope" className="px-4 py-8 sm:px-6">
          <div className={`${wrap} rounded-[2rem] bg-[#242238] p-6 text-white sm:p-12`}>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#c9eedc] px-3 py-1 text-xs font-extrabold text-[#1d6a4a]"><Search className="size-3.5" /> COMING SOON</span>
            <h2 className="mt-4 text-4xl font-extrabold tracking-tight">SCOPE</h2>
            <p className="mt-1 text-lg font-bold text-[#c8bfff]">Your AI Research Studio.</p>
            <p className="mt-3 max-w-2xl text-white/75">Explore research sources, compare literature, organize evidence, and discover new perspectives with an AI research companion.</p>
            <p className="mt-6 text-xs font-bold uppercase tracking-widest text-white/50">Rencana kemampuan</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {RESEARCH.map((r) => <li key={r} className="rounded-full border border-white/20 px-3 py-1.5 text-sm">{r}</li>)}
            </ul>
            <p className="mt-6 text-sm text-white/60">SCOPE belum tersedia. Pencarian dan verifikasi sumber akademik belum berjalan, dan tidak ada kredit yang dipotong untuknya.</p>
          </div>
        </section>

        <section id="pricing" className={section}>
          <div className={wrap}>
            <Heading eyebrow="Pricing" title="One workspace. One price. No per-seat fees." text="Harga per workspace, bukan per orang. Mulai gratis; paket berbayar menyusul." />
            <PricingCards />
            <p className="mx-auto mt-6 max-w-2xl text-center text-xs text-muted-foreground">
              1 permintaan AI yang berhasil = 1 kredit, dipakai bersama satu workspace dan reset tiap bulan. Fitur dan harga paket Coming Soon bisa berubah sebelum rilis. Selama masa awal, batas anggota, project, dan storage belum memblokir apa pun.
            </p>
          </div>
        </section>

        <section id="faq" className={`${section} bg-card`}>
          <div className="mx-auto max-w-2xl">
            <Heading eyebrow="FAQ" title="Yang sering ditanyakan" />
            <div className="flex flex-col gap-2">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group rounded-2xl border bg-background p-4">
                  <summary className="cursor-pointer font-bold">{q}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={section}>
          <div className={`${wrap} rounded-[2rem] border bg-primary-soft p-8 text-center sm:p-14`}>
            <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">Your next competition deserves a better workspace.</h2>
            <Button asChild size="lg" className="mt-6"><Link href="/register">Start for Free <ArrowRight /></Link></Button>
          </div>
        </section>
      </main>

      <footer className="border-t px-4 py-10 sm:px-6">
        <div className={`${wrap} flex flex-col gap-6 sm:flex-row sm:justify-between`}>
          <div className="max-w-sm">
            <Logo />
            <p className="mt-2 text-sm text-muted-foreground">Workspace kolaborasi untuk tim kompetisi mahasiswa: chat, task, deadline, deliverable, dan AI.</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm font-semibold">
            {NAV.map(([label, href]) => <a key={href} href={href} className="text-foreground/70 hover:text-primary">{label}</a>)}
            <Link href="/login" className="text-foreground/70 hover:text-primary">Masuk</Link>
            <Link href="/register" className="text-foreground/70 hover:text-primary">Daftar</Link>
          </nav>
        </div>
        <p className={`${wrap} mt-8 text-xs text-muted-foreground`}>© {new Date().getFullYear()} {APP_NAME}</p>
      </footer>
    </div>
  );
}
