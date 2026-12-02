"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import type { AiPreferences } from "@/lib/types";
import { saveAiPreferencesAction } from "./actions";

const EMPTY: AiPreferences = { language: "auto", style: "auto", level: "auto", interests: "", goals: "" };

export function PreferencesPanel({ initial }: { initial: AiPreferences }) {
  const router = useRouter();
  const [value, setValue] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const set = <K extends keyof AiPreferences>(key: K, next: AiPreferences[K]) => setValue((v) => ({ ...v, [key]: next }));

  const save = async (next: AiPreferences) => {
    setBusy(true);
    const res = await saveAiPreferencesAction(next);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    setValue(next);
    toast.success(res.message ?? "Tersimpan");
    router.refresh();
  };

  const select = (label: string, key: "language" | "style" | "level", options: [string, string][]) => (
    <label className="grid gap-1 text-xs font-semibold">
      {label}
      <NativeSelect value={value[key]} onChange={(e) => set(key, e.target.value as never)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </NativeSelect>
    </label>
  );

  return (
    <details className="rounded-2xl border bg-card p-4 shadow-soft">
      <summary className="cursor-pointer text-sm font-bold">⚙️ Preferensi AI kamu</summary>
      <p className="mt-2 text-xs text-muted-foreground">Opsional, hanya kamu yang bisa melihatnya, dan ikut dikirim saat kamu bertanya. AI tidak menyimpan apa pun dari percakapan secara otomatis.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {select("Bahasa", "language", [["auto", "Otomatis"], ["id", "Indonesia"], ["en", "English"]])}
        {select("Gaya penjelasan", "style", [["auto", "Otomatis"], ["simple", "Simpel"], ["step", "Langkah demi langkah"], ["detailed", "Detail"]])}
        {select("Level belajar", "level", [["auto", "Otomatis"], ["beginner", "Pemula"], ["intermediate", "Menengah"], ["advanced", "Lanjut"]])}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-semibold">
          Minat
          <Input value={value.interests} maxLength={200} placeholder="mis. UI/UX, business plan" onChange={(e) => set("interests", e.target.value)} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          Target akademik / karier
          <Input value={value.goals} maxLength={200} placeholder="mis. lolos final GEMASTIK" onChange={(e) => set("goals", e.target.value)} />
        </label>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => save(EMPTY)}>Hapus preferensi</Button>
        <Button type="button" size="sm" loading={busy} onClick={() => save(value)}>Simpan</Button>
      </div>
    </details>
  );
}
