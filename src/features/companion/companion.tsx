"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Copy, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { askCompanionAction } from "./actions";
import { ProposalList, type Draft } from "./proposals";
import { MAX_MESSAGE, QUICK_ACTIONS, recentHistory, TONES, type Intent, type Tone } from "./shared";

type Message = { id: string; role: "user" | "assistant"; text: string; drafts?: Draft[]; cached?: boolean };
type Option = { id: string; name: string };

export function Companion({
  workspaceId, userId, projectId, projects, members, aiReady,
}: { workspaceId: string; userId: string; projectId: string | null; projects: Option[]; members: Option[]; aiReady: boolean }) {
  const router = useRouter();
  // Kept in this browser tab only; nothing is stored on the server.
  const storageKey = `companion:${userId}:${workspaceId}:${projectId ?? "personal"}`;
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [tone, setTone] = React.useState<Tone>("auto");
  const [pending, setPending] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState<{ error: string; text: string; intent: Intent } | null>(null);
  const end = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) setMessages(saved);
    } catch {
      /* start fresh */
    }
    setLoaded(true);
  }, [storageKey]);

  React.useEffect(() => {
    if (!loaded) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {
      /* storage full or blocked: history just won't survive a reload */
    }
  }, [messages, loaded, storageKey]);

  React.useEffect(() => {
    if (pending || messages.length) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages.length, pending]);

  const send = async (text: string, intent: Intent) => {
    const message = text.trim();
    if (message.length < 2 || pending) return;
    setPending(message);
    setFailed(null);
    setInput("");
    try {
      const res = await askCompanionAction(workspaceId, {
        requestId: crypto.randomUUID?.(), intent, tone, projectId, message, history: recentHistory(messages.map(({ role, text: t }) => ({ role, text: t })), message),
      });
      if (!res.ok) setFailed({ error: res.error, text: message, intent });
      else {
        router.refresh(); // updates the credit meter
        const id = `${Date.now()}`;
        setMessages((list) => [
          ...list,
          { id: `${id}-u`, role: "user", text: message },
          {
            id: `${id}-a`, role: "assistant", text: res.data.reply, cached: res.data.cached,
            drafts: res.data.proposals.map((p, i) => ({ ...p, key: `${id}-${i}`, selected: true })),
          },
        ]);
      }
    } catch {
      setFailed({ error: "Koneksi bermasalah. Coba lagi ya.", text: message, intent });
    }
    setPending(null);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Disalin");
    } catch {
      toast.error("Tidak bisa menyalin");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {QUICK_ACTIONS.map((a) => (
          <button
            key={a.intent}
            type="button"
            disabled={Boolean(pending) || !aiReady}
            onClick={() => send(input.trim() ? a.topic.replace("{topic}", () => input.trim()).slice(0, MAX_MESSAGE) : a.empty, a.intent)}
            className="rounded-2xl border bg-card p-3 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-primary disabled:pointer-events-none disabled:opacity-50"
          >
            <span className="text-xl" aria-hidden>{a.emoji}</span>
            <span className="mt-1 block text-sm font-bold">{a.label}</span>
            <span className="block text-xs text-muted-foreground">{a.hint}</span>
          </button>
        ))}
      </div>

      {!aiReady && (
        <p role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          AI belum diaktifkan di server.
        </p>
      )}

      <div className="flex flex-col gap-4" aria-live="polite">
        {messages.length === 0 && !pending && (
          <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Halo! Tanya apa aja, atau pilih tombol di atas ✨ Ketik topiknya dulu kalau mau hasil yang lebih pas.
          </p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-stretch")}>
            <div className={cn("min-w-0 whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed", m.role === "user" ? "max-w-[85%] bg-primary text-primary-foreground" : "border bg-card shadow-soft")}>
              {m.text}
            </div>
            {m.role === "assistant" && (
              <>
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  <button type="button" onClick={() => copy(m.text)} className="inline-flex items-center gap-1 font-semibold hover:text-foreground">
                    <Copy className="size-3" /> Salin
                  </button>
                  <span>Dibuat AI, cek lagi sebelum dipakai{m.cached ? " · dari cache" : ""}</span>
                </div>
                <ProposalList
                  workspaceId={workspaceId}
                  drafts={m.drafts ?? []}
                  projects={projects}
                  members={members}
                  fixedProject={Boolean(projectId)}
                  onChange={(drafts) => setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, drafts } : x)))}
                  onCreated={() => router.refresh()}
                />
              </>
            )}
          </div>
        ))}
        {pending && (
          <>
            <div className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-primary px-4 py-3 text-sm text-primary-foreground opacity-70">{pending}</div>
            <div role="status" className="animate-pulse rounded-2xl border bg-card px-4 py-3 text-sm font-semibold text-muted-foreground">Lagi mikir… ✨</div>
          </>
        )}
        {failed && !pending && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-destructive/40 bg-destructive/5 p-3 text-sm font-semibold text-destructive">
            <span>{failed.error}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => send(failed.text, failed.intent)}>Coba lagi</Button>
          </div>
        )}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input, "chat");
        }}
        className="rounded-3xl border bg-card p-3 shadow-lift"
      >
        <Textarea
          aria-label="Pesan untuk AI Companion"
          placeholder="Tulis pertanyaan, topik, atau tempel draft/kriteria lomba di sini…"
          value={input}
          maxLength={MAX_MESSAGE}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(hover: hover)").matches) {
              e.preventDefault();
              send(input, "chat");
            }
          }}
          className="min-h-[72px] border-0 shadow-none"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <NativeSelect aria-label="Gaya bahasa" value={tone} onChange={(e) => setTone(e.target.value as Tone)} className="h-9 w-44">
            {Object.entries(TONES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
          {messages.length > 0 && (
            <Button type="button" variant="ghost" size="sm" disabled={Boolean(pending)} onClick={() => setMessages([])}>
              <Trash2 /> Hapus percakapan
            </Button>
          )}
          <Button type="submit" className="ml-auto" loading={Boolean(pending)} disabled={!aiReady || input.trim().length < 2}>
            {!pending && <Send />} Kirim
          </Button>
        </div>
      </form>
      <p className="text-xs text-muted-foreground">
        Saat kamu bertanya, pesanmu, preferensi, dan ringkasan data yang relevan dikirim ke penyedia AI (Groq atau Google Gemini; cadangan: OpenRouter bila diaktifkan). Riwayat hanya disimpan di tab browser ini.
      </p>
    </div>
  );
}
