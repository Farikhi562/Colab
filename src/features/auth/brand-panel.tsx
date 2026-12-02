import { CalendarClock, CheckCircle2, Sparkles } from "lucide-react";

/** Decorative product preview shown beside auth forms on large screens. */
export function BrandPanel() {
  return (
    <aside aria-hidden className="force-light relative hidden overflow-hidden bg-[#efecfd] text-foreground lg:block">
      <div className="bg-dots absolute inset-0 opacity-70" />
      <div className="absolute -right-24 -top-24 size-[420px] rounded-full bg-[#dcd5fb] blur-3xl" />
      <div className="absolute -bottom-32 -left-20 size-[380px] rounded-full bg-[#c9eedc] blur-3xl opacity-80" />

      <div className="relative flex h-full flex-col justify-center gap-10 px-14 py-16 xl:px-20">
        <div className="max-w-md">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-primary shadow-soft">
            <Sparkles className="size-3.5" /> Untuk GEMASTIK, hackathon, dan lainnya
          </span>
          <h2 className="mt-4 text-[2rem] font-extrabold leading-tight tracking-tight text-balance">
            Semua anggota tim tahu harus ngapain, kapan, dan progresnya.
          </h2>
          <p className="mt-3 text-[15px] text-foreground/70">
            Tidak perlu lagi gulir WhatsApp untuk cari siapa mengerjakan apa. Susun milestone, bagi tugas, dan lihat proyekmu terbentuk.
          </p>
        </div>

        <div className="relative h-[300px] max-w-lg">
          <div className="absolute left-0 top-0 w-[290px] rotate-[-2deg] rounded-2xl border border-white bg-white/95 p-4 shadow-lift">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-violet-100">💼</span>
              <div>
                <p className="text-sm font-bold">GEMASTIK XIX</p>
                <p className="text-xs text-muted-foreground">Pengembangan Bisnis TIK</p>
              </div>
            </div>
            <div className="mt-4 h-2 rounded-full bg-primary-soft">
              <div className="h-2 w-[68%] rounded-full bg-primary" />
            </div>
            <div className="mt-2 flex justify-between text-xs font-semibold text-muted-foreground">
              <span>17 dari 25 tugas</span>
              <span className="text-primary">68%</span>
            </div>
          </div>

          <div className="absolute right-0 top-24 w-[260px] rotate-[2.5deg] rounded-2xl border border-white bg-white/95 p-4 shadow-lift">
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">Tinggi</span>
            <p className="mt-2 text-sm font-bold">Rampungkan pitch deck</p>
            <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                <CalendarClock className="size-3.5" /> Besok
              </span>
              <span className="grid size-6 place-items-center rounded-full bg-sky-100 text-[10px] font-bold text-sky-700">RA</span>
            </div>
          </div>

          <div className="absolute bottom-0 left-10 flex items-center gap-2 rounded-xl bg-white/95 px-3.5 py-2.5 text-sm font-semibold shadow-lift">
            <CheckCircle2 className="size-4 text-emerald-500" /> Keren! Proposal rampung 🎉
          </div>
        </div>
      </div>
    </aside>
  );
}
