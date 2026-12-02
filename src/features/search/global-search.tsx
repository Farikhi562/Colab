"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Command, Search } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { globalSearchAction, type GlobalSearchResult } from "./actions";

export function GlobalSearch({ workspaceId, compact = false }: { workspaceId: string; compact?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  React.useEffect(() => {
    if (!open || query.trim().length < 2) { setResults([]); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const result = await globalSearchAction(workspaceId, query);
      if (cancelled) return;
      setResults(result.ok ? result.data : []);
      setError(result.ok ? null : result.error);
      setLoading(false);
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, query, workspaceId]);
  const grouped = React.useMemo(() => results.reduce<Record<string, GlobalSearchResult[]>>((acc, item) => ((acc[item.kind] ??= []).push(item), acc), {}), [results]);
  const openResult = (href: string) => { setOpen(false); setQuery(""); router.push(href); };
  return <>
    <button type="button" onClick={() => setOpen(true)} className={compact ? "inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" : "flex h-9 w-full items-center gap-2 rounded-lg border border-border bg-background px-2.5 text-sm text-muted-foreground hover:bg-muted/70"} aria-label="Cari di ruang kerja">
      <Search className="size-4 shrink-0" />{!compact && <><span className="flex-1 text-left">Cari di ruang kerja</span><kbd className="rounded border bg-card px-1.5 py-0.5 text-[10px]">⌘ K</kbd></>}
    </button>
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery(""); }}>
      <DialogContent className="top-[10%] max-h-[78dvh] translate-y-0 sm:top-[14%] sm:max-w-2xl sm:translate-y-0" hideClose>
        <DialogHeader className="pb-3"><DialogTitle className="text-base">Cari di ruang kerja</DialogTitle><DialogDescription>Proyek, tugas, chat, file, deliverable, dan milestone.</DialogDescription></DialogHeader>
        <div className="px-5 pb-3"><div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ketik minimal 2 karakter…" className="pl-9" /></div></div>
        <DialogBody className="border-t pt-2">
          {query.trim().length < 2 ? <p className="py-8 text-center text-sm text-muted-foreground">Mulai dengan mengetik kata kunci.</p> : loading ? <p className="py-8 text-center text-sm text-muted-foreground">Sedang mencari…</p> : error ? <p role="alert" className="py-8 text-center text-sm text-destructive">{error}</p> : results.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Tidak ada hasil yang cocok.</p> : Object.entries(grouped).map(([kind, items]) => <section key={kind} className="mb-3"><h3 className="px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">{kind}</h3>{items.map((item) => <Link key={`${kind}-${item.id}`} href={item.href} onClick={(e) => { e.preventDefault(); openResult(item.href); }} className="block rounded-lg px-2.5 py-2.5 hover:bg-muted focus-visible:bg-muted"><div className="truncate text-sm font-semibold">{item.title}</div><div className="mt-0.5 truncate text-xs text-muted-foreground">{item.snippet} <span className="text-primary">· {item.context}</span></div></Link>)}</section>)}
        </DialogBody>
        <div className="flex items-center gap-1 border-t px-5 py-2 text-[11px] text-muted-foreground"><Command className="size-3" /> K untuk membuka pencarian</div>
      </DialogContent>
    </Dialog>
  </>;
}
