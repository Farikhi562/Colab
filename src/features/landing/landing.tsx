import Link from "next/link";
import {
  ArrowRight, Bot, CalendarClock, FolderKanban, KanbanSquare, MessagesSquare, PackageCheck, Search, Send, Sparkles, Users,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/constants";
import { PLANS } from "@/lib/plans";
import { BrandFilm } from "./brand-film";
import { PlanComparison, PricingCards } from "./pricing";
import { AiExample, BoardPreview, ChatPreview, SubmissionPreview } from "./previews";

const NAV = [["Fitur", "#fitur"], ["AI", "#ai"], ["Cara Kerja", "#cara-kerja"], ["Harga", "#pricing"], ["Panduan", "/panduan"], ["FAQ", "#faq"]] as const;

const PROBLEMS = [
  ["💬", "Keputusan penting tenggelam di grup WhatsApp."],
  ["🤷", "Nggak jelas siapa ngerjain apa."],
  ["⏰", "Deadline baru diingat H-1."],
  ["🗂️", "File proposal tercecer di mana-mana."],
  ["😮‍💨", "Ketua tim susah memantau progres."],
];

const SOLUTION = [
  [Users, "Ruang Kerja", "Satu rumah untuk tim, dengan undangan anggota."],
  [FolderKanban, "Proyek", "Satu lomba, satu proyek, lengkap dengan milestone dan file."],
  [MessagesSquare, "Obrolan Tim", "Diskusi per proyek, pesan bisa langsung jadi tugas."],
  [KanbanSquare, "Papan Tugas", "Kanban dengan PIC, prioritas, dan tenggat."],
  [PackageCheck, "Deliverable", "Pantau status tiap berkas yang wajib dikumpulkan."],
  [Send, "Pusat Pengumpulan", "Lihat kesiapan sebelum berkas dikirim."],
  [Sparkles, "Asisten AI", "AI Companion untukmu, AI Mission Control untuk tim."],
] as const;

const STEPS = [
  ["Buat ruang kerja", "Daftar gratis, kasih nama tim."],
  ["Undang teman", "Bagikan link undangan ke anggota."],
  ["Atur proyek & tugas", "Mulai dari template atau dari nol."],
  ["Kerja bareng sampai terkumpul", "Pantau progres, deadline, dan deliverable."],
];

const RESEARCH = [
  "Pencarian sumber riset", "Ringkasan literatur akademik", "Perbandingan beberapa makalah", "Pemetaan bukti",
  "Penelusuran celah riset", "Catatan riset terstruktur", "Bantuan sitasi",
];

const FAQ: [string, string][] = [
  ["Apakah ada paket gratis?", `Ada. ${PLANS.pijar.name} gratis, Rp0 per ruang kerja per bulan, dan bisa dipakai sekarang.`],
  ["Bagaimana kredit AI dihitung?", "1 permintaan AI yang kamu kirim dan berhasil dijawab = 1 kredit. Permintaan yang gagal tidak memotong kredit, jawaban dari cache tidak dihitung, dan AI tidak pernah jalan sendiri di belakang layar. Saat kamu bertanya, data yang relevan dikirim ke Google Gemini."],
  ["Apakah kredit AI dibagi antar anggota?", `Ya. Satu ruang kerja punya satu kolam kredit bulanan untuk AI Companion dan AI Mission Control (${PLANS.pijar.limits.aiCredits} di ${PLANS.pijar.name}), reset tiap awal bulan waktu Jakarta.`],
  ["Bisa undang teman satu tim?", "Bisa. Buat link undangan dari menu Members atau saat onboarding."],
  ["Apakah pembayaran sudah tersedia?", `Belum. ${PLANS.rakit.name} dan ${PLANS.orbit.name} masih Segera Hadir, dan kami tidak meminta data pembayaran apa pun.`],
  ["Bisa ganti paket nanti?", `Pergantian paket belum tersedia karena paket berbayar belum dibuka. Sekarang ruang kerja baru memakai ${PLANS.pijar.name}.`],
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
            <a href="#pricing" className="px-2 text-sm font-semibold md:hidden">Harga</a>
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
                Diskusi, tugas, tenggat, file, dan AI yang ikut mikir. Semua kebutuhan tim kompetisi dalam satu ruang kerja.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg"><Link href="/register">Mulai Gratis <ArrowRight /></Link></Button>
                <Button asChild size="lg" variant="outline"><a href="#cara-kerja">Lihat Cara Kerja</a></Button>
              </div>
              <p className="mt-4 text-sm font-semibold text-muted-foreground">Satu ruang kerja. Satu harga. Tanpa biaya per orang.</p>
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

        <section id="brand-film" className="scroll-mt-20 px-4 pb-16 pt-4 sm:px-6 sm:pb-24 sm:pt-8">
          <div className="mx-auto w-full max-w-[960px]">
            <Heading eyebrow="Brand film" title="Kenali Kolab dalam 40 detik" text="Lihat bagaimana Kolab membantu tim mengelola komunikasi, proyek, tugas, dan deadline dalam satu workspace." />
            <BrandFilm />
          </div>
        </section>

        <section className={`${section} bg-card`}>
          <div className={wrap}>
            <Heading eyebrow="Masalahnya" title="Kebanyakan aplikasi, kurang koordinasi." text="Idenya sudah bagus. Yang sering bikin tumbang justru koordinasinya." />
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
            <Heading eyebrow="Solusinya" title="Semua kebutuhan tim kompetisimu, dari ide sampai pengumpulan." text="Fokus ke kompetisinya. Biar ruang kerjamu yang mengurus koordinasi." />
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
                <p className="mt-3 text-sm font-semibold">Plus kalender tenggat, notifikasi, dan pencarian di seluruh ruang kerja.</p>
              </li>
            </ul>
          </div>
        </section>

        <section id="ai" className={`${section} bg-card`}>
          <div className={wrap}>
            <Heading eyebrow="Pengalaman AI" title="Dua AI, dua tugas yang jelas." text="Keduanya hanya mengubah data setelah kamu setujui." />
            <div className="grid gap-4 lg:grid-cols-2">
              <article className="rounded-3xl border bg-background p-6">
                <h3 className="flex items-center gap-2 text-lg font-extrabold"><Bot className="size-5 text-primary" /> AI Companion</h3>
                <p className="mt-1 text-sm text-muted-foreground">Asisten pribadimu untuk merencanakan, menulis, belajar, mencari ide, dan kerjaan harian.</p>
                <AiExample kind="companion" ask="Bantu aku siapin jawaban kalau juri nanya soal pembeda ide kita." answer={["Mulai dari masalah yang spesifik.", "Sebut satu alternatif yang ada, lalu bedanya.", "Tutup dengan bukti yang timmu punya."]} />
              </article>
              <article className="rounded-3xl border bg-background p-6">
                <h3 className="flex items-center gap-2 text-lg font-extrabold"><Sparkles className="size-5 text-primary" /> AI Mission Control</h3>
                <p className="mt-1 text-sm text-muted-foreground">Membaca data proyek: hambatan, pembagian kerja, dan usulan rencana yang bisa dijalankan.</p>
                <AiExample kind="mission" ask="Apa hambatan terbesar kita?" answer={["Riset pengguna sudah lewat tenggat.", "Prototipe belum punya PIC.", "Usulan: tentukan PIC hari ini."]} />
              </article>
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">Contoh percakapan untuk ilustrasi. Jawaban AI bisa berbeda dan perlu dicek.</p>
          </div>
        </section>

        <section id="cara-kerja" className={section}>
          <div className={wrap}>
            <Heading eyebrow="Cara kerja" title="Empat langkah sampai pengumpulan." />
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
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#c9eedc] px-3 py-1 text-xs font-extrabold text-[#1d6a4a]"><Search className="size-3.5" /> SEGERA HADIR</span>
            <h2 className="mt-4 text-4xl font-extrabold tracking-tight">SCOPE</h2>
            <p className="mt-1 text-lg font-bold text-[#c8bfff]">Studio Riset AI-mu.</p>
            <p className="mt-3 max-w-2xl text-white/75">Jelajahi sumber riset, bandingkan literatur, rapikan bukti, dan temukan sudut pandang baru bersama pendamping riset berbasis AI.</p>
            <p className="mt-6 text-xs font-bold uppercase tracking-widest text-white/50">Rencana kemampuan</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {RESEARCH.map((r) => <li key={r} className="rounded-full border border-white/20 px-3 py-1.5 text-sm">{r}</li>)}
            </ul>
            <p className="mt-6 text-sm text-white/60">SCOPE belum tersedia. Pencarian dan verifikasi sumber akademik belum berjalan, dan tidak ada kredit yang dipotong untuknya.</p>
          </div>
        </section>

        <section id="pricing" className={section}>
          <div className={wrap}>
            <Heading eyebrow="Harga" title="Satu ruang kerja. Satu harga. Tanpa biaya per orang." text="Harga per ruang kerja, bukan per anggota. Mulai gratis; paket berbayar menyusul." />
            <PricingCards />
            <PlanComparison />
            <p className="mx-auto mt-6 max-w-2xl text-center text-xs text-muted-foreground">
              1 permintaan AI yang berhasil = 1 kredit, dipakai bersama satu ruang kerja dan reset tiap bulan. Paket berbayar belum bisa dibeli; fitur dan harganya bisa berubah sebelum rilis.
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
            <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">Kompetisimu berikutnya layak punya ruang kerja yang lebih baik.</h2>
            <Button asChild size="lg" className="mt-6"><Link href="/register">Mulai Gratis <ArrowRight /></Link></Button>
          </div>
        </section>
      </main>

      <footer className="border-t px-4 py-10 sm:px-6">
        <div className={`${wrap} flex flex-col gap-6 sm:flex-row sm:justify-between`}>
          <div className="max-w-sm">
            <Logo />
            <p className="mt-2 text-sm text-muted-foreground">Ruang kerja kolaborasi untuk tim kompetisi mahasiswa: obrolan, tugas, tenggat, deliverable, dan AI.</p>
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
