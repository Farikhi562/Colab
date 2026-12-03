"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, FileText, ImagePlus, Loader2, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { discardUploadAction, prepareUploadAction, registerFileAction } from "@/features/resources/actions";
import { formatBytes } from "@/lib/files";
import { cn } from "@/lib/utils";
import { analyzeCompetitionAction, createFromIntakeAction, prepareIntakeUploadAction } from "./actions";
import {
  INFO_FIELDS, MAX_ATTACHMENTS, MAX_DESCRIPTION, MAX_TOTAL_BYTES, composeInfo, intakeMime, validateIntakeFile,
  type Draft, type DraftItem, type FieldKey, type Origin,
} from "./schema";

interface Picked {
  id: string;
  file: File;
  preview: string | null;
  progress: number | null;
}

type Row<T> = T & { id: string; include: boolean };

const STAGES = ["Sedang membaca informasi lomba...", "Mencari tanggal penting...", "Menyusun persyaratan...", "Menyiapkan rancangan project..."];

function put(url: string, file: File, contentType: string, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Unggah “${file.name}” gagal.`)));
    xhr.onerror = () => reject(new Error("Jaringan bermasalah, cek koneksimu."));
    xhr.send(file);
  });
}

const withIds = <T,>(items: T[]): Row<T>[] => items.map((x) => ({ ...x, id: crypto.randomUUID(), include: true }));

export function IntakeFlow({ workspaceId, credits }: { workspaceId: string; credits: number | null }) {
  const router = useRouter();
  const [description, setDescription] = React.useState("");
  const [files, setFiles] = React.useState<Picked[]>([]);
  const [busy, setBusy] = React.useState<"" | "analyze" | "create" | "attach">("");
  const [stage, setStage] = React.useState(0);
  const [error, setError] = React.useState("");
  const [dragging, setDragging] = React.useState(false);

  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [intakeKey, setIntakeKey] = React.useState("");
  const [milestones, setMilestones] = React.useState<Row<DraftItem>[]>([]);
  const [deliverables, setDeliverables] = React.useState<Row<DraftItem>[]>([]);
  const [tasks, setTasks] = React.useState<Row<Draft["tasks"][number]>[]>([]);
  const [projectId, setProjectId] = React.useState<string | null>(null);
  const attached = React.useRef(new Set<string>());
  const lock = React.useRef(false);

  React.useEffect(() => {
    if (busy !== "analyze") return;
    // Rotating status text only; it does not claim any percentage.
    const timer = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 5000);
    return () => clearInterval(timer);
  }, [busy]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      const problem = validateIntakeFile(file.name, file.size);
      if (problem) toast.error(`${file.name}: ${problem}`);
      else if (next.length >= MAX_ATTACHMENTS) toast.error(`Maksimal ${MAX_ATTACHMENTS} file.`);
      else if (next.reduce((n, p) => n + p.file.size, file.size) > MAX_TOTAL_BYTES) toast.error("Total ukuran file maksimal 40 MB.");
      else next.push({ id: crypto.randomUUID(), file, progress: null, preview: intakeMime(file.name).startsWith("image/") ? URL.createObjectURL(file) : null });
    }
    setFiles(next);
  }

  const removeFile = (id: string) => {
    const gone = files.find((f) => f.id === id);
    if (gone?.preview) URL.revokeObjectURL(gone.preview);
    setFiles(files.filter((f) => f.id !== id));
  };
  const setProgress = (id: string, progress: number | null) => setFiles((xs) => xs.map((x) => (x.id === id ? { ...x, progress } : x)));

  async function analyze() {
    if (lock.current) return;
    lock.current = true;
    setBusy("analyze");
    setStage(0);
    setError("");
    const staged: { path: string; name: string }[] = [];
    try {
      for (const p of files) {
        const prep = await prepareIntakeUploadAction(workspaceId, p.file.name, p.file.size);
        if (!prep.ok) throw new Error(prep.error);
        staged.push({ path: prep.data.path, name: p.file.name });
        await put(prep.data.signedUrl, p.file, prep.data.contentType, (pct) => setProgress(p.id, pct));
      }
      const res = await analyzeCompetitionAction(workspaceId, { requestKey: crypto.randomUUID(), description, files: staged });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDraft(res.data);
      setIntakeKey(crypto.randomUUID());
      setMilestones(withIds(res.data.milestones));
      setDeliverables(withIds(res.data.deliverables));
      setTasks(withIds(res.data.tasks));
      window.scrollTo({ top: 0 });
    } catch (cause) {
      await Promise.all(staged.map((s) => discardUploadAction(s.path)));
      setError(cause instanceof Error && cause.message ? cause.message : "Analisis gagal. Coba lagi ya.");
    } finally {
      files.forEach((p) => setProgress(p.id, null));
      setBusy("");
      lock.current = false;
    }
  }

  /** Attaches the original files to the new project's Resource Hub; safe to retry. */
  async function attach(id: string) {
    setBusy("attach");
    let failed = 0;
    for (const p of files) {
      if (attached.current.has(p.id)) continue;
      try {
        const prep = await prepareUploadAction({ projectId: id, fileName: p.file.name, size: p.file.size, mimeType: p.file.type });
        if (!prep.ok) throw new Error(prep.error);
        await put(prep.data.signedUrl, p.file, prep.data.contentType, (pct) => setProgress(p.id, pct));
        const saved = await registerFileAction({
          projectId: id, taskId: null, deliverableId: null, category: "documents", description: "",
          title: p.file.name.slice(0, 160), fileName: p.file.name, path: prep.data.path,
        });
        if (!saved.ok) throw new Error(saved.error);
        attached.current.add(p.id);
      } catch (cause) {
        failed++;
        toast.error(`${p.file.name}: ${cause instanceof Error ? cause.message : "gagal dilampirkan"}`);
      }
    }
    setBusy("");
    if (failed) setError(`Project sudah dibuat, tapi ${failed} file belum terlampir.`);
    else router.push(`/w/${workspaceId}/projects/${id}`);
  }

  async function create() {
    if (!draft || lock.current) return;
    lock.current = true;
    setBusy("create");
    setError("");
    const f = draft.fields;
    const stamp = (v: string) => (!v ? "" : v.includes("T") ? v : `${v}T23:59`);
    const keep = <T extends { include: boolean; title: string }>(rows: T[]) => rows.filter((r) => r.include && r.title.trim());
    try {
      const res = await createFromIntakeAction(
        workspaceId,
        intakeKey,
        {
          name: f.name.value, competitionName: f.name.value.slice(0, 120), category: f.category.value, organizer: f.organizer.value,
          description: f.description.value, icon: "🏆", color: "violet", status: "planning",
          registrationDeadline: stamp(f.registrationDeadline.value), submissionDeadline: stamp(f.submissionDeadline.value),
        },
        composeInfo(f),
        {
          milestones: keep(milestones).map((m) => ({ title: m.title, dueDate: m.dueDate || null })),
          deliverables: keep(deliverables).map((d) => ({ title: d.title, dueDate: d.dueDate || null })),
          tasks: keep(tasks).map((t) => ({ title: t.title, priority: t.priority, dueDate: null })),
        },
      );
      if (!res.ok) {
        setError(res.error);
        setBusy("");
        return;
      }
      setProjectId(res.data.id);
      toast.success("Project dibuat 🎉");
      await attach(res.data.id);
    } finally {
      lock.current = false;
    }
  }

  const setField = (key: FieldKey, value: string) =>
    setDraft((d) => d && { ...d, fields: { ...d.fields, [key]: { ...d.fields[key], value, needsCheck: false, origin: value ? "user" : "none", source: value ? "Diisi olehmu" : "" } } });

  const alert = error && (
    <p role="alert" className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p>
  );

  if (projectId && busy !== "attach") {
    return (
      <div className="flex flex-col gap-3">
        {alert}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { setError(""); void attach(projectId); }}>Coba lampirkan lagi</Button>
          <Button asChild variant="outline"><Link href={`/w/${workspaceId}/projects/${projectId}`}>Buka project</Link></Button>
        </div>
      </div>
    );
  }

  if (draft) {
    const sections = [["info", "Informasi Kompetisi"], ["dates", "Tanggal Penting"], ["rules", "Persyaratan"]] as const;
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-2xl bg-primary-soft p-3 text-sm">
          Cek dulu hasilnya, ubah yang kurang pas. <b>Belum ada yang dibuat</b> sampai kamu tekan “Buat Project”.
        </p>
        {sections.map(([section, title]) => (
          <section key={section} className="rounded-3xl border bg-card p-4 shadow-soft sm:p-5">
            <h2 className="mb-3 font-extrabold">{title}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {INFO_FIELDS.filter((s) => s.section === section).map((spec) => {
                const field = draft.fields[spec.key];
                const long = "long" in spec;
                // Dates with a time keep it; others use a plain date picker.
                const type = "date" in spec ? (field.value.includes("T") ? "datetime-local" : "date") : "text";
                const props = {
                  id: `f-${spec.key}`, value: field.value, maxLength: spec.max, placeholder: "Belum ditemukan",
                  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setField(spec.key, e.target.value),
                };
                return (
                  <div key={spec.key} className={cn("min-w-0", long && "sm:col-span-2")}>
                    <label htmlFor={props.id} className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-bold">
                      {spec.label}
                      <Badges origin={field.origin} needsCheck={field.needsCheck} />
                    </label>
                    {long ? <Textarea rows={3} {...props} /> : <Input type={type} {...props} />}
                    {field.source && <p className="mt-1 truncate text-[11px] text-muted-foreground">Sumber: {field.source}</p>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <section className="rounded-3xl border bg-card p-4 shadow-soft sm:p-5">
          <h2 className="font-extrabold">Rencana Persiapan</h2>
          <p className="mb-3 text-xs text-muted-foreground">Hilangkan centang untuk yang tidak perlu.</p>
          <ItemList title="Milestone" rows={milestones} onChange={setMilestones} dated />
          <ItemList title="Deliverable" rows={deliverables} onChange={setDeliverables} dated />
          <ItemList title="Tugas awal" rows={tasks} onChange={setTasks} />
        </section>
        {files.length > 0 && <p className="text-xs text-muted-foreground">{files.length} file asli akan disimpan di File & Tautan project.</p>}
        {alert}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button size="lg" onClick={create} loading={busy !== ""} disabled={!draft.fields.name.value.trim()}>Buat Project</Button>
          <Button size="lg" variant="ghost" onClick={() => { setDraft(null); setError(""); }} disabled={busy !== ""}>Ulangi dari awal</Button>
        </div>
        {!draft.fields.name.value.trim() && <p className="text-xs font-semibold text-amber-700">Isi nama lomba dulu ya.</p>}
      </div>
    );
  }

  const analyzing = busy === "analyze";
  const ready = files.length > 0 || description.trim().length >= 15;
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl border bg-card p-4 shadow-soft sm:p-5">
        <label htmlFor="intake-text" className="mb-2 block font-extrabold">Ceritain lombanya</label>
        <Textarea
          id="intake-text" rows={5} maxLength={MAX_DESCRIPTION} value={description} disabled={analyzing}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Contoh: Aku mau ikut kompetisi business plan tingkat nasional. Timku terdiri dari 4 orang dan kami perlu menyiapkan proposal, prototype, serta presentasi..."
        />
      </section>

      <section
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (!analyzing) addFiles(e.dataTransfer.files); }}
        className={cn("rounded-3xl border-2 border-dashed bg-card p-4 sm:p-5", dragging && "border-primary bg-primary-soft")}
      >
        <h2 className="font-extrabold">Flyer dan guidebook</h2>
        <p className="mb-3 text-xs text-muted-foreground">Tarik file ke sini atau pilih. Maksimal {MAX_ATTACHMENTS} file, 15 MB per file (total 40 MB). Guidebook tebal boleh, hanya prosesnya lebih lama.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <Pick label="Pilih flyer" icon={<ImagePlus />} accept=".jpg,.jpeg,.png,.webp" disabled={analyzing} onPick={addFiles} />
          <Pick label="Foto pakai kamera" icon={<Camera />} accept="image/jpeg,image/png" capture disabled={analyzing} onPick={addFiles} />
          <Pick label="Pilih guidebook PDF" icon={<FileText />} accept=".pdf,application/pdf" disabled={analyzing} onPick={addFiles} />
        </div>
        {files.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {files.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-2xl border bg-background p-2">
                {p.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local object URL
                  <img src={p.preview} alt={`Pratinjau ${p.file.name}`} className="size-14 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-muted"><FileText className="size-5" /></span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.file.name}</p>
                  <p className="text-xs text-muted-foreground">{formatBytes(p.file.size)}{p.progress !== null && ` · terunggah ${p.progress}%`}</p>
                  {p.progress !== null && <progress className="h-1 w-full accent-primary" max={100} value={p.progress} />}
                </div>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Hapus ${p.file.name}`} onClick={() => removeFile(p.id)} disabled={analyzing}>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {alert}
      {analyzing ? (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-primary-soft p-4 text-sm font-semibold">
          <Loader2 className="size-4 animate-spin" /> {STAGES[stage]}
        </p>
      ) : (
        <Button size="lg" onClick={analyze} disabled={!ready || credits === 0}>
          <Sparkles /> Bantu Siapkan Project
        </Button>
      )}
      <p className="text-center text-xs text-muted-foreground">
        Cerita dan file dikirim ke penyedia AI untuk dibaca.{" "}
        {credits === 0
          ? "Kredit AI ruang kerja bulan ini habis. Paket berbayar segera hadir."
          : `Satu analisis memakai 1 kredit AI${credits === null ? "" : ` (sisa ${credits})`}. Gagal tidak memotong kredit.`}
      </p>
    </div>
  );
}

function Pick({ label, icon, accept, capture, disabled, onPick }: {
  label: string; icon: React.ReactNode; accept: string; capture?: boolean; disabled: boolean; onPick: (f: FileList | null) => void;
}) {
  return (
    <label className={cn(
      "flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border bg-background p-3 text-center text-sm font-semibold hover:border-primary focus-within:ring-2 focus-within:ring-ring [&_svg]:size-5 [&_svg]:text-primary",
      disabled && "pointer-events-none opacity-50",
      // The camera button only makes sense on touch devices.
      capture && "hidden pointer-coarse:flex",
    )}>
      {icon}
      {label}
      <input
        type="file" className="sr-only" accept={accept} disabled={disabled} multiple={!capture} capture={capture ? "environment" : undefined}
        onChange={(e) => { onPick(e.target.files); e.target.value = ""; }}
      />
    </label>
  );
}

function Badges({ origin, needsCheck }: { origin: Origin; needsCheck: boolean }) {
  const tag = {
    document: ["Dari dokumen", "bg-emerald-100 text-emerald-800"],
    user: ["Darimu", "bg-sky-100 text-sky-800"],
    ai: ["Saran AI", "bg-violet-100 text-violet-800"],
    none: ["Belum ditemukan", "bg-slate-100 text-slate-600"],
  }[origin];
  return (
    <>
      <span className={cn("rounded-full px-2 py-0.5 text-[10px]", tag![1])}>{tag![0]}</span>
      {needsCheck && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">Perlu dikonfirmasi</span>}
    </>
  );
}

type Editable = { title: string; dueDate?: string; origin?: Origin; source?: string; needsCheck?: boolean };

function ItemList<T extends Editable>({ title, rows, onChange, dated }: {
  title: string; rows: Row<T>[]; onChange: (rows: Row<T>[]) => void; dated?: boolean;
}) {
  const patch = (id: string, p: Partial<Row<Editable>>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
  return (
    <div className="mt-4">
      <h3 className="mb-2 text-sm font-bold">{title}</h3>
      {rows.length === 0 && <p className="text-xs text-muted-foreground">Tidak ada usulan.</p>}
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.id} className={cn("rounded-2xl border p-2", !r.include && "opacity-50")}>
            <div className="flex flex-wrap items-center gap-2">
              <input type="checkbox" className="size-5 accent-primary" checked={r.include} onChange={(e) => patch(r.id, { include: e.target.checked })} aria-label={`Sertakan ${r.title}`} />
              <Input className="h-9 min-w-40 flex-1" value={r.title} maxLength={120} onChange={(e) => patch(r.id, { title: e.target.value })} aria-label={`Judul ${title}`} />
              {dated && <Input type="date" className="h-9 w-40" value={r.dueDate ?? ""} onChange={(e) => patch(r.id, { dueDate: e.target.value })} aria-label={`Tanggal ${title}`} />}
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Hapus ${r.title}`} onClick={() => onChange(rows.filter((x) => x.id !== r.id))}>
                <Trash2 />
              </Button>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-7 text-[11px] text-muted-foreground">
              <Badges origin={r.origin ?? "ai"} needsCheck={Boolean(r.needsCheck)} />
              {r.source}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
