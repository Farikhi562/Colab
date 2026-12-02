"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Lightbulb, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { BoardPreview, ChatPreview, SubmissionPreview } from "@/features/landing/previews";
import { GUIDE } from "./content";

const VISUALS = { board: <BoardPreview />, chat: <ChatPreview />, submission: <SubmissionPreview /> };

export function GuideView({ workspaceId }: { workspaceId: string | null }) {
  const [query, setQuery] = React.useState("");
  const needle = query.trim().toLowerCase();
  const sections = GUIDE.map((s, i) => ({ ...s, number: i + 1 })).filter(
    (s) => !needle || [s.title, s.summary, s.example ?? "", ...s.steps].join(" ").toLowerCase().includes(needle),
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[250px_1fr]">
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <label className="relative block">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Cari di panduan" placeholder="Cari di panduan…" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
        </label>
        <nav aria-label="Daftar isi" className="mt-3 rounded-2xl border bg-card p-3 text-sm">
          <ol className="flex flex-col gap-1">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="block rounded-lg px-2 py-1 font-semibold text-foreground/80 hover:bg-muted hover:text-primary">
                  {s.number}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col gap-4">
        {sections.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Tidak ada yang cocok. Coba kata lain.</p>}
        {sections.map((s) => {
          const href = s.href ?? (s.path ? (workspaceId ? `/w/${workspaceId}${s.path}` : "/dashboard") : null);
          return (
            <section key={s.id} id={s.id} className="scroll-mt-6 rounded-3xl border bg-card p-5 shadow-soft sm:p-6">
              <h2 className="text-lg font-extrabold tracking-tight">
                <span className="mr-2 text-primary">{s.number}.</span>
                {s.title}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{s.summary}</p>
              <ol className="mt-4 flex flex-col gap-2 text-sm">
                {s.steps.map((step, i) => (
                  <li key={step} className="flex gap-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">{i + 1}</span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
              {s.example && (
                <p className="mt-4 flex gap-2 rounded-2xl bg-muted/70 p-3 text-sm">
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span><b>Contoh:</b> {s.example}</span>
                </p>
              )}
              {s.visual && <div className="mt-4 max-w-md">{VISUALS[s.visual]}</div>}
              {href && (
                <Link href={href} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary">
                  {s.linkLabel} <ArrowRight className="size-4" />
                </Link>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
