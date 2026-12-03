"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { IconPicker } from "@/components/ui/icon-picker";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { COMPETITION_CATEGORIES, PROJECT_ICONS, PROJECT_STATUS, PROJECT_STATUS_KEYS } from "@/lib/constants";
import { toDateTimeLocal } from "@/lib/dates";
import type { ColorKey, Project } from "@/lib/types";
import { projectSchema } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { createProjectAction, createProjectWithPlanAction, updateProjectAction } from "../actions";
import { getTemplate } from "@/lib/templates";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PlanEditor, TemplatePicker, planFromTemplate, planToRows, type Plan } from "./template-plan";

interface ProjectFormDialogProps {
  workspaceId: string;
  project?: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProjectFormDialog({ workspaceId, project, open, onOpenChange }: ProjectFormDialogProps) {
  const router = useRouter();
  const isEdit = Boolean(project);
  const defaults = React.useMemo(
    () => ({
      name: project?.name ?? "",
      competitionName: project?.competition_name ?? "",
      category: project?.category ?? "",
      organizer: project?.organizer ?? "",
      description: project?.description ?? "",
      // Only sent when editing an existing project.
      competitionInfo: project ? (project.competition_info ?? "") : undefined,
      icon: project?.icon ?? "🏆",
      color: (project?.color ?? "violet") as string,
      registrationDeadline: toDateTimeLocal(project?.registration_deadline),
      submissionDeadline: toDateTimeLocal(project?.submission_deadline),
      status: (project?.status ?? "planning") as string,
    }),
    [project],
  );
  const form = useForm({ resolver: zodResolver(projectSchema), defaultValues: defaults });
  const [step, setStep] = React.useState<"template" | "details" | "plan">(isEdit ? "details" : "template");
  const [templateId, setTemplateId] = React.useState<string | null>(null);
  const [plan, setPlan] = React.useState<Plan | null>(null);
  const { errors, isSubmitting } = form.formState;
  const icon = form.watch("icon");
  const color = form.watch("color") as ColorKey;

  React.useEffect(() => {
    if (open) {
      form.reset(defaults);
      setStep(isEdit ? "details" : "template");
      setTemplateId(null);
      setPlan(null);
    }
  }, [open, defaults, form, isEdit]);

  function chooseTemplate(id: string | null) {
    setTemplateId(id);
    const t = getTemplate(id);
    setPlan(t ? planFromTemplate(t) : null);
    if (t) {
      if (!form.getValues("category")) form.setValue("category", t.category);
      form.setValue("icon", t.emoji);
    }
  }
  const submissionDate = (form.watch("submissionDeadline") || "").slice(0, 10) || null;

  const onSubmit = form.handleSubmit(async (values) => {
    if (!isEdit && plan && step === "details") {
      setStep("plan");
      return;
    }
    const res = isEdit
      ? await updateProjectAction(workspaceId, project!.id, values)
      : plan
        ? await createProjectWithPlanAction(workspaceId, values, planToRows(plan, submissionDate))
        : await createProjectAction(workspaceId, values);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Tersimpan");
    onOpenChange(false);
    if (!isEdit && res.data && typeof res.data === "object" && "id" in res.data) {
      router.push(`/w/${workspaceId}/projects/${res.data.id}`);
    } else {
      router.refresh();
    }
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Ubah proyek" : step === "template" ? "Mulai proyek kompetisi" : step === "plan" ? "Sesuaikan rencanamu" : "Proyek kompetisi baru"}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Perbarui detail kompetisi dan tenggatnya."
                : step === "template"
                  ? "Pilih templat untuk saran milestone, deliverable, dan tugas, atau mulai kosong."
                  : step === "plan"
                    ? `Berdasarkan “${getTemplate(templateId)?.name}”. Tidak ada yang dibuat sebelum kamu konfirmasi.`
                    : "Isi dasarnya dulu. Semua bisa diubah nanti."}
            </DialogDescription>
          </DialogHeader>
          {step === "template" && (
            <DialogBody>
              <TemplatePicker value={templateId} onChange={chooseTemplate} />
            </DialogBody>
          )}
          {step === "plan" && plan && (
            <DialogBody>
              <PlanEditor plan={plan} onChange={setPlan} submissionDate={submissionDate} />
            </DialogBody>
          )}
          <DialogBody className={cn("flex flex-col gap-5", step !== "details" && "hidden")}>
            <div className="flex items-start gap-4">
              <IconPicker
                icon={icon}
                color={color}
                icons={PROJECT_ICONS}
                onChange={(v) => {
                  form.setValue("icon", v.icon, { shouldDirty: true });
                  form.setValue("color", v.color, { shouldDirty: true });
                }}
                label="Ikon dan warna proyek"
              />
              <Field label="Nama proyek" htmlFor="p-name" error={errors.name?.message} className="flex-1">
                <Input id="p-name" placeholder="GEMASTIK XIX — Pengembangan Bisnis TIK" autoFocus aria-invalid={!!errors.name} {...form.register("name")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kompetisi" htmlFor="p-comp" optional error={errors.competitionName?.message}>
                <Input id="p-comp" placeholder="GEMASTIK XIX" {...form.register("competitionName")} />
              </Field>
              <Field label="Kategori" htmlFor="p-cat" optional error={errors.category?.message}>
                <Input id="p-cat" list="competition-categories" placeholder="Business Plan / ICT" {...form.register("category")} />
                <datalist id="competition-categories">
                  {COMPETITION_CATEGORIES.map((c) => <option key={c} value={c} />)}
                </datalist>
              </Field>
              <Field label="Penyelenggara" htmlFor="p-org" optional error={errors.organizer?.message}>
                <Input id="p-org" placeholder="Puspresnas" {...form.register("organizer")} />
              </Field>
              <Field label="Status" htmlFor="p-status">
                <NativeSelect id="p-status" {...form.register("status")}>
                  {PROJECT_STATUS_KEYS.map((s) => <option key={s} value={s}>{PROJECT_STATUS[s].label}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Tenggat pendaftaran" htmlFor="p-reg" optional error={errors.registrationDeadline?.message}>
                <Input id="p-reg" type="datetime-local" {...form.register("registrationDeadline")} />
              </Field>
              <Field label="Tenggat pengumpulan" htmlFor="p-sub" optional error={errors.submissionDeadline?.message}>
                <Input id="p-sub" type="datetime-local" aria-invalid={!!errors.submissionDeadline} {...form.register("submissionDeadline")} />
              </Field>
            </div>
            <Field label="Deskripsi" htmlFor="p-desc" optional error={errors.description?.message}>
              <Textarea id="p-desc" rows={3} placeholder="Apa yang sedang kamu buat? Ada syarat penting dari buku panduan?" {...form.register("description")} />
            </Field>
            {isEdit && (
              <Field label="Info lomba & persyaratan" htmlFor="p-info" optional error={errors.competitionInfo?.message}>
                <Textarea id="p-info" rows={6} placeholder="Ketentuan peserta, format pengumpulan, kriteria penilaian, tanggal lain…" {...form.register("competitionInfo")} />
              </Field>
            )}
          </DialogBody>
          <DialogFooter>
            {!isEdit && step !== "template" ? (
              <Button type="button" variant="ghost" className="sm:mr-auto" onClick={() => setStep(step === "plan" ? "details" : "template")} disabled={isSubmitting}>
                <ArrowLeft /> Kembali
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Batal</Button>
            {step === "template" ? (
              <Button type="button" onClick={() => setStep("details")}>Lanjut <ArrowRight /></Button>
            ) : (
              <Button type="submit" loading={isSubmitting}>
                {isEdit ? "Simpan perubahan" : plan && step === "details" ? <>Lanjut: sesuaikan rencana <ArrowRight /></> : "Buat proyek"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
