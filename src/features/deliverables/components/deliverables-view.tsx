"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarClock, Check, CheckCheck, ClipboardList, Plus, RotateCcw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { AttachmentsPanel } from "@/features/resources/components/attachments-panel";
import { DELIVERABLE_STATUS, DELIVERABLE_STATUS_KEYS } from "@/lib/constants";
import { formatDateTime, toDateTimeLocal } from "@/lib/dates";
import { computeReadiness, isDeliverableOverdue } from "@/lib/deliverables";
import { deliverableSuggestions } from "@/lib/templates";
import type { Deliverable, DeliverableStatus, Member, WorkspaceRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { deliverableSchema } from "@/lib/validation";
import {
  confirmSubmissionAction, createDeliverableAction, deleteDeliverableAction, saveReviewerNotesAction, setDeliverableStatusAction,
  updateDeliverableAction,
} from "../actions";

export function DeliverableStatusBadge({ status, className }: { status: DeliverableStatus; className?: string }) {
  const s = DELIVERABLE_STATUS[status];
  return (
    <Badge className={cn(s.className, className)}>
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {s.label}
    </Badge>
  );
}

export function DueLabel({ d, className }: { d: Pick<Deliverable, "due_at" | "status">; className?: string }) {
  if (!d.due_at) return <span className={cn("text-xs text-muted-foreground", className)}>Tanpa tenggat</span>;
  const overdue = isDeliverableOverdue(d);
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", overdue ? "text-rose-600" : "text-muted-foreground", className)}>
      <CalendarClock className="size-3.5" />
      {overdue && "Terlambat ·"}
      {formatDateTime(d.due_at)}
    </span>
  );
}

const canEdit = (d: Deliverable, uid: string, role: WorkspaceRole) => role === "owner" || role === "admin" || d.created_by === uid || d.assignee_id === uid;

interface Props {
  projectId: string;
  projectCategory: string | null;
  initial: Deliverable[];
  members: Member[];
  currentUserId: string;
  role: WorkspaceRole;
  initialOpenId: string | null;
}

export function DeliverablesView({ projectId, projectCategory, initial, members, currentUserId, role, initialOpenId }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = React.useState(initial);
  React.useEffect(() => setItems(initial), [initial]);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [openId, setOpenId] = React.useState<string | null>(initialOpenId);
  const [filter, setFilter] = React.useState<"all" | DeliverableStatus | "overdue">("all");
  const memberById = React.useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const readiness = computeReadiness(items);
  const isAdmin = role === "owner" || role === "admin";

  const replace = (d: Deliverable) => setItems((xs) => xs.map((x) => (x.id === d.id ? d : x)));
  const visible = items.filter((d) => (filter === "all" ? true : filter === "overdue" ? isDeliverableOverdue(d) : d.status === filter));
  const open = openId ? items.find((d) => d.id === openId) ?? null : null;

  async function quickStatus(d: Deliverable, status: DeliverableStatus) {
    const prev = d;
    replace({ ...d, status });
    const res = await setDeliverableStatusAction(d.id, status);
    if (!res.ok) {
      toast.error(res.error);
      replace(prev);
    } else replace(res.data);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-soft sm:flex-row sm:items-center sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <p className="text-sm font-bold">Kesiapan pengumpulan</p>
            <p className="text-sm font-extrabold tabular-nums">{readiness.total === 0 ? "—" : `${readiness.percent}%`}</p>
          </div>
          <Progress value={readiness.percent} label="Kesiapan pengumpulan" />
          <p className="mt-2 text-xs text-muted-foreground">
            {readiness.total === 0
              ? "Tambahkan hasil yang diminta kompetisi untuk mulai memantau kesiapan."
              : `${readiness.ready} dari ${readiness.total} disetujui atau terkumpul${readiness.overdue ? ` · ${readiness.overdue} terlambat` : ""}${readiness.needsReview ? ` · ${readiness.needsReview} menunggu tinjauan` : ""}`}
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="shrink-0"><Plus /> Tambah deliverable</Button>
      </div>

      {items.length > 0 && (
        <div className="scrollbar-thin flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Saring deliverable">
          {(["all", ...DELIVERABLE_STATUS_KEYS, "overdue"] as const).map((k) => {
            const count = k === "all" ? items.length : k === "overdue" ? readiness.overdue : readiness.byStatus[k];
            const label = k === "all" ? "Semua" : k === "overdue" ? "Terlambat" : DELIVERABLE_STATUS[k].label;
            return (
              <button
                key={k}
                role="tab"
                aria-selected={filter === k}
                onClick={() => setFilter(k)}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold ring-1 ring-inset transition",
                  filter === k ? "bg-foreground text-background ring-foreground" : "bg-card text-muted-foreground ring-border hover:text-foreground",
                )}
              >
                {label} <span className="tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          emoji="📦"
          title="Belum ada deliverable"
          description="Daftarkan semua hasil yang diminta penyelenggara (proposal, pitch deck, prototipe…) dan tentukan penanggung jawabnya."
          action={<Button onClick={() => setCreateOpen(true)}><Plus /> Tambah deliverable pertama</Button>}
        />
      ) : visible.length === 0 ? (
        <EmptyState compact emoji="✨" title="Kosong di sini" description="Tidak ada deliverable yang cocok dengan filter ini." />
      ) : (
        <ul className="flex flex-col rounded-2xl border bg-card p-1.5 shadow-soft" aria-label="Deliverable">
          {visible.map((d) => {
            const a = d.assignee_id ? memberById.get(d.assignee_id) : undefined;
            const editable = canEdit(d, currentUserId, role);
            return (
              <li key={d.id} className="flex flex-col gap-2 rounded-xl px-3 py-3 transition hover:bg-muted/60 sm:flex-row sm:items-center sm:gap-3">
                <button onClick={() => setOpenId(d.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Buka deliverable ${d.title}`}>
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2", d.status === "submitted" ? "border-emerald-500 bg-emerald-500 text-white" : d.status === "approved" ? "border-sky-500 bg-sky-500 text-white" : "border-[#cfcadf]")}>
                    {d.status === "submitted" ? <CheckCheck className="size-3.5" /> : d.status === "approved" ? <Check className="size-3.5" strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold">{d.title}</span>
                    <DueLabel d={d} />
                  </span>
                </button>
                <div className="flex items-center gap-2 pl-9 sm:pl-0">
                  {a ? (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <UserAvatar name={a.profile.full_name} src={a.profile.avatar_url} seed={a.user_id} size="xs" />
                      <span className="max-w-[110px] truncate">{a.profile.full_name}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Belum ada PIC</span>
                  )}
                  <NativeSelect
                    value={d.status}
                    disabled={!editable || (d.status === "submitted" && !isAdmin)}
                    onChange={(e) => {
                      const v = e.target.value as DeliverableStatus;
                      if (v === "submitted") return setOpenId(d.id);
                      void quickStatus(d, v);
                    }}
                    className="h-8 w-[136px] text-[13px]"
                    aria-label={`Status ${d.title}`}
                  >
                    {DELIVERABLE_STATUS_KEYS.map((s) => (
                      <option key={s} value={s} disabled={(s === "approved" || s === "submitted") && !isAdmin}>
                        {DELIVERABLE_STATUS[s].label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <DeliverableFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        members={members}
        isAdmin={isAdmin}
        suggestions={deliverableSuggestions(projectCategory).filter((s) => !items.some((d) => d.title.toLowerCase() === s.toLowerCase()))}
        onSubmit={async (values) => {
          const res = await createDeliverableAction(projectId, values);
          if (!res.ok) return void toast.error(res.error);
          setItems((xs) => [...xs, res.data]);
          toast.success("Deliverable ditambahkan");
          setCreateOpen(false);
        }}
      />

      <DeliverableSheet
        deliverable={open}
        onOpenChange={(o) => {
          if (!o) {
            setOpenId(null);
            if (initialOpenId) router.replace(pathname);
          }
        }}
        projectId={projectId}
        members={members}
        memberById={memberById}
        currentUserId={currentUserId}
        role={role}
        onChange={replace}
        onDeleted={(id) => setItems((xs) => xs.filter((x) => x.id !== id))}
      />
    </div>
  );
}

function DeliverableFormDialog({
  open, onOpenChange, members, isAdmin, suggestions, deliverable, onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  members: Member[];
  isAdmin: boolean;
  suggestions: string[];
  deliverable?: Deliverable;
  onSubmit: (values: ReturnType<typeof deliverableSchema.parse>) => Promise<void>;
}) {
  const defaults = React.useMemo(
    () => ({
      title: deliverable?.title ?? "",
      description: deliverable?.description ?? "",
      assigneeId: deliverable?.assignee_id ?? "unassigned",
      dueAt: toDateTimeLocal(deliverable?.due_at),
      status: (deliverable?.status === "submitted" ? "approved" : deliverable?.status ?? "not_started") as string,
    }),
    [deliverable],
  );
  const form = useForm({ resolver: zodResolver(deliverableSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  return (
    <Dialog open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>Deliverable baru</DialogTitle>
            <DialogDescription>Hasil yang wajib dikumpulkan: beri nama, penanggung jawab, dan tenggat.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="Judul" htmlFor="dl-title" error={errors.title?.message}>
              <Input id="dl-title" autoFocus placeholder="Pitch Deck" aria-invalid={!!errors.title} {...form.register("title")} />
            </Field>
            {suggestions.length > 0 && (
              <div className="-mt-2 flex flex-wrap gap-1.5">
                {suggestions.slice(0, 6).map((s) => (
                  <button key={s} type="button" onClick={() => form.setValue("title", s, { shouldValidate: true })} className="rounded-full border bg-card px-2.5 py-1 text-xs font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-primary">
                    + {s}
                  </button>
                ))}
              </div>
            )}
            <Field label="Deskripsi" htmlFor="dl-desc" optional error={errors.description?.message}>
              <Textarea id="dl-desc" rows={3} placeholder="Syarat dari buku panduan: format, batas halaman, nama file…" {...form.register("description")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Penanggung jawab" htmlFor="dl-assignee">
                <NativeSelect id="dl-assignee" {...form.register("assigneeId")}>
                  <option value="unassigned">Belum ada PIC</option>
                  {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.profile.full_name || m.profile.email}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Tenggat" htmlFor="dl-due" optional error={errors.dueAt?.message}>
                <Input id="dl-due" type="datetime-local" {...form.register("dueAt")} />
              </Field>
              <Field label="Status" htmlFor="dl-status">
                <NativeSelect id="dl-status" {...form.register("status")}>
                  {DELIVERABLE_STATUS_KEYS.filter((s) => s !== "submitted").map((s) => (
                    <option key={s} value={s} disabled={s === "approved" && !isAdmin}>{DELIVERABLE_STATUS[s].label}</option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Batal</Button>
            <Button type="submit" loading={isSubmitting}>Tambah deliverable</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeliverableSheet({
  deliverable: d, onOpenChange, projectId, members, memberById, currentUserId, role, onChange, onDeleted,
}: {
  deliverable: Deliverable | null;
  onOpenChange: (o: boolean) => void;
  projectId: string;
  members: Member[];
  memberById: Map<string, Member>;
  currentUserId: string;
  role: WorkspaceRole;
  onChange: (d: Deliverable) => void;
  onDeleted: (id: string) => void;
}) {
  const isAdmin = role === "owner" || role === "admin";
  const [confirmSubmit, setConfirmSubmit] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [savingNotes, setSavingNotes] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(deliverableSchema), defaultValues: { title: "", description: "", assigneeId: "unassigned", dueAt: "", status: "not_started" as string } });
  const { errors, isSubmitting, isDirty } = form.formState;

  // Sync from the server, but never overwrite something the user is still editing.
  const syncedNotes = React.useRef<string>("");
  const syncedId = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!d) return;
    const fresh = d.id !== syncedId.current;
    syncedId.current = d.id;
    if (fresh || !form.formState.isDirty) {
      form.reset({
        title: d.title,
        description: d.description ?? "",
        assigneeId: d.assignee_id ?? "unassigned",
        dueAt: toDateTimeLocal(d.due_at),
        status: d.status === "submitted" ? "approved" : d.status,
      });
    }
    setNotes((current) => (fresh || current === syncedNotes.current ? (d.reviewer_notes ?? "") : current));
    syncedNotes.current = d.reviewer_notes ?? "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.id, d?.updated_at]);

  if (!d) return null;
  const editable = canEdit(d, currentUserId, role);
  const deletable = isAdmin || d.created_by === currentUserId;
  const reviewer = d.reviewed_by ? memberById.get(d.reviewed_by)?.profile.full_name : null;
  const submitter = d.submitted_by ? memberById.get(d.submitted_by)?.profile.full_name : null;

  async function setStatus(status: DeliverableStatus) {
    if (!d) return;
    setBusy(status);
    const res = await setDeliverableStatusAction(d.id, status);
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    onChange(res.data);
    toast.success(`Status: ${DELIVERABLE_STATUS[status].label}`);
  }

  const save = form.handleSubmit(async (values) => {
    const res = await updateDeliverableAction(d.id, values);
    if (!res.ok) return void toast.error(res.error);
    form.reset({
      title: res.data.title,
      description: res.data.description ?? "",
      assigneeId: res.data.assignee_id ?? "unassigned",
      dueAt: toDateTimeLocal(res.data.due_at),
      status: res.data.status === "submitted" ? "approved" : res.data.status,
    });
    onChange(res.data);
    toast.success("Tersimpan");
  });

  // Workflow buttons depend on the current status.
  const flow: { status: DeliverableStatus; label: string; adminOnly?: boolean }[] =
    d.status === "not_started" ? [{ status: "in_progress", label: "Mulai kerjakan" }]
    : d.status === "in_progress" ? [{ status: "in_review", label: "Minta tinjauan" }]
    : d.status === "in_review" ? [{ status: "approved", label: "Setujui", adminOnly: true }, { status: "in_progress", label: "Minta revisi", adminOnly: true }]
    : d.status === "approved" ? [{ status: "in_review", label: "Buka tinjauan lagi", adminOnly: true }]
    : [];

  return (
    <Sheet open={d !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-[600px]">
        <div className="flex items-center gap-2 border-b px-5 py-3.5 pr-12">
          <ClipboardList className="size-4 text-primary" />
          <SheetTitle className="truncate text-[15px] font-bold">{d.title}</SheetTitle>
          <DeliverableStatusBadge status={d.status} className="ml-auto shrink-0" />
        </div>
        <SheetDescription className="sr-only">Detail deliverable, tinjauan, dan lampiran</SheetDescription>
        <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-5">
          {/* Workflow */}
          <div className="rounded-2xl border bg-muted/40 p-4">
            <ol className="flex items-center gap-1" aria-label="Alur deliverable">
              {DELIVERABLE_STATUS_KEYS.map((s, i) => {
                const reached = DELIVERABLE_STATUS_KEYS.indexOf(d.status) >= i;
                return (
                  <li key={s} className="flex flex-1 flex-col items-center gap-1 text-center">
                    <span className={cn("h-1.5 w-full rounded-full", reached ? DELIVERABLE_STATUS[s].bar : "bg-border")} />
                    <span className={cn("text-[10px] font-semibold leading-tight sm:text-[11px]", reached ? "text-foreground" : "text-muted-foreground")}>{DELIVERABLE_STATUS[s].label}</span>
                  </li>
                );
              })}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              {flow.filter((f) => !f.adminOnly || isAdmin).map((f) => (
                <Button key={f.status} size="sm" variant={f.status === "approved" ? "default" : "outline"} disabled={!editable} loading={busy === f.status} onClick={() => setStatus(f.status)}>
                  {f.status === "approved" && <Check />} {f.label}
                </Button>
              ))}
              {isAdmin && d.status !== "submitted" && (
                <Button size="sm" variant={d.status === "approved" ? "default" : "ghost"} onClick={() => setConfirmSubmit(true)} className={cn(d.status === "approved" && "bg-emerald-600 hover:bg-emerald-700")}>
                  <Send /> Konfirmasi pengumpulan
                </Button>
              )}
              {isAdmin && d.status === "submitted" && (
                <Button size="sm" variant="ghost" loading={busy === "approved"} onClick={() => setStatus("approved")}><RotateCcw /> Batalkan pengumpulan</Button>
              )}
              {d.status === "in_review" && !isAdmin && <p className="text-xs text-muted-foreground">Menunggu pemilik/admin meninjau.</p>}
            </div>
            {(d.reviewed_at || d.submitted_at) && (
              <p className="mt-3 text-xs text-muted-foreground">
                {d.submitted_at && <>Dikumpulkan oleh <span className="font-semibold text-foreground">{submitter ?? "mantan anggota"}</span> · {formatDateTime(d.submitted_at)}<br /></>}
                {d.reviewed_at && <>Terakhir ditinjau oleh <span className="font-semibold text-foreground">{reviewer ?? "mantan anggota"}</span> · {formatDateTime(d.reviewed_at)}</>}
              </p>
            )}
          </div>

          {/* Details */}
          <form onSubmit={save} noValidate className="mt-5 flex flex-col gap-4">
            <fieldset disabled={!editable} className="flex flex-col gap-4">
              <Field label="Judul" htmlFor="ds-title" error={errors.title?.message}>
                <Input id="ds-title" aria-invalid={!!errors.title} {...form.register("title")} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Penanggung jawab" htmlFor="ds-assignee">
                  <NativeSelect id="ds-assignee" {...form.register("assigneeId")}>
                    <option value="unassigned">Belum ada PIC</option>
                    {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.profile.full_name || m.profile.email}</option>)}
                  </NativeSelect>
                </Field>
                <Field label="Tenggat" htmlFor="ds-due" optional error={errors.dueAt?.message}>
                  <Input id="ds-due" type="datetime-local" {...form.register("dueAt")} />
                </Field>
              </div>
              <Field label="Deskripsi" htmlFor="ds-desc" optional error={errors.description?.message}>
                <Textarea id="ds-desc" rows={3} {...form.register("description")} />
              </Field>
            </fieldset>
            {editable && isDirty && (
              <div className="flex justify-end gap-2 animate-fade-up">
                <Button type="button" size="sm" variant="ghost" onClick={() => form.reset()}>Buang</Button>
                <Button type="submit" size="sm" loading={isSubmitting}>Simpan perubahan</Button>
              </div>
            )}
            {!editable && <p className="text-xs text-amber-700">Hanya lihat: admin, pembuat, atau penanggung jawab yang bisa mengubah.</p>}
          </form>

          {/* Reviewer notes */}
          <section className="mt-6" aria-label="Catatan peninjau">
            <label htmlFor="ds-notes" className="text-[13px] font-bold">Catatan peninjau</label>
            {isAdmin ? (
              <>
                <Textarea id="ds-notes" className="mt-2" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Masukan untuk tim: apa yang perlu diperbaiki sebelum disetujui…" maxLength={4000} />
                {notes !== (d.reviewer_notes ?? "") && (
                  <div className="mt-2 flex justify-end">
                    <Button
                      size="sm"
                      loading={savingNotes}
                      onClick={async () => {
                        setSavingNotes(true);
                        const res = await saveReviewerNotesAction(d.id, { notes });
                        setSavingNotes(false);
                        if (!res.ok) return void toast.error(res.error);
                        syncedNotes.current = res.data.reviewer_notes ?? "";
                        setNotes(syncedNotes.current);
                        onChange(res.data);
                        toast.success("Catatan peninjau tersimpan");
                      }}
                    >
                      Simpan catatan
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <p className="mt-2 whitespace-pre-wrap rounded-xl bg-muted/50 p-3 text-sm text-foreground/85">{d.reviewer_notes || "Belum ada catatan peninjau."}</p>
            )}
          </section>

          <div className="mt-6">
            <AttachmentsPanel projectId={projectId} deliverableId={d.id} members={memberById} currentUserId={currentUserId} role={role} allowLinks category="submission" />
          </div>
        </div>
        {deletable && (
          <div className="flex justify-end border-t px-5 py-3">
            <Button variant="destructive-ghost" size="sm" onClick={() => setConfirmDelete(true)}><Trash2 /> Hapus deliverable</Button>
          </div>
        )}

        <ConfirmDialog
          open={confirmSubmit}
          onOpenChange={setConfirmSubmit}
          title="Konfirmasi sudah dikumpulkan?"
          description={
            <>
              Konfirmasi hanya setelah tim <strong>benar-benar mengumpulkan “{d.title}”</strong> ke penyelenggara. Disetujui saja belum berarti terkumpul.
              {d.status !== "approved" && <span className="mt-2 block font-semibold text-amber-700">Perhatian: deliverable ini belum disetujui.</span>}
            </>
          }
          confirmLabel="Ya, sudah dikumpulkan"
          onConfirm={async () => {
            const res = await confirmSubmissionAction(d.id);
            if (!res.ok) return void toast.error(res.error);
            onChange(res.data);
            setConfirmSubmit(false);
            toast.success("Pengumpulan dikonfirmasi 🎉");
          }}
        />
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Hapus deliverable?"
          description={`"${d.title}" beserta lampirannya akan dihapus permanen.`}
          confirmLabel="Hapus"
          destructive
          onConfirm={async () => {
            const res = await deleteDeliverableAction(d.id);
            if (!res.ok) return void toast.error(res.error);
            setConfirmDelete(false);
            onOpenChange(false);
            onDeleted(d.id);
            toast.success("Deliverable dihapus");
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
