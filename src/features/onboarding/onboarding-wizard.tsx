"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check, FolderKanban, ListChecks, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { COMPETITION_CATEGORIES } from "@/lib/constants";
import { projectSchema } from "@/lib/validation";
import { cn, firstName } from "@/lib/utils";
import { createProjectAction, createProjectWithPlanAction } from "@/features/projects/actions";
import { PROJECT_TEMPLATES, type ProjectTemplate } from "@/lib/templates";
import { PlanEditor, planFromTemplate, planToRows, TemplatePicker, type Plan } from "@/features/projects/components/template-plan";
import { InviteForm } from "@/features/workspace/components/invite-dialog";
import { WorkspaceForm } from "@/features/workspace/components/workspace-form";

const STEPS = ["Mulai", "Workspace", "Tim", "Project"] as const;

export function OnboardingWizard({ name, startAt = 0 }: { name: string; startAt?: number }) {
  const router = useRouter();
  const [step, setStep] = React.useState(startAt);
  const [workspaceId, setWorkspaceId] = React.useState<string | null>(null);

  const finish = (projectId?: string) => {
    if (!workspaceId) return router.push("/dashboard");
    router.push(projectId ? `/w/${workspaceId}/projects/${projectId}/board` : `/w/${workspaceId}`);
    router.refresh();
  };

  return (
    <div className="w-full max-w-xl">
      <ol className="mb-8 flex items-center gap-2" aria-label="Onboarding progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition",
                i < step ? "bg-primary text-primary-foreground" : i === step ? "bg-primary-soft text-primary ring-2 ring-primary/30" : "bg-muted text-muted-foreground",
              )}
              aria-current={i === step ? "step" : undefined}
            >
              {i < step ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn("hidden text-xs font-semibold sm:block", i === step ? "text-foreground" : "text-muted-foreground")}>{s}</span>
            {i < STEPS.length - 1 && <span className={cn("h-px flex-1", i < step ? "bg-primary" : "bg-border")} />}
          </li>
        ))}
      </ol>

      <div key={step} className="rounded-3xl border bg-card p-6 shadow-lift sm:p-8 animate-fade-up">
        {step === 0 && (
          <div>
            <span className="text-4xl" aria-hidden>👋</span>
            <h1 className="mt-4 text-[1.7rem] font-extrabold leading-tight tracking-tight">Halo, {firstName(name)}! Siap ikut kompetisi?</h1>
            <p className="mt-2 text-[15px] text-muted-foreground">Siapkan workspace tim dan mulai susun project pertamamu. Bisa dilewati kapan saja.</p>
            <ul className="mt-6 flex flex-col gap-3">
              {[
                { icon: <Users />, title: "Satu workspace untuk tim", text: "Undang teman lewat link yang aman." },
                { icon: <FolderKanban />, title: "Project kompetisi yang rapi", text: "Deadline, milestone, dan resource terkumpul." },
                { icon: <ListChecks />, title: "Semua tahu langkah berikutnya", text: "Atur task di board, ngobrol di chat, dan pantau submission." },
              ].map((f) => (
                <li key={f.title} className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary [&_svg]:size-4">{f.icon}</span>
                  <span>
                    <span className="block text-sm font-bold">{f.title}</span>
                    <span className="text-[13px] text-muted-foreground">{f.text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Button size="lg" className="mt-8 w-full sm:w-auto" onClick={() => setStep(1)}>
              Yuk, mulai <ArrowRight />
            </Button>
          </div>
        )}

        {step === 1 && (
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Buat workspace tim</h1>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">Pakai nama timmu, misalnya &ldquo;NEXA Competition Team&rdquo;.</p>
            <WorkspaceForm
              submitLabel="Create workspace"
              onCreated={(id) => {
                setWorkspaceId(id);
                toast.success("Workspace created 🎉");
                setStep(2);
              }}
            />
          </div>
        )}

        {step === 2 && workspaceId && (
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Undang teman satu tim</h1>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">Buat link undangan dan bagikan ke grup timmu.</p>
            <InviteForm workspaceId={workspaceId} callerRole="owner" />
            <div className="mt-8 flex justify-between gap-2">
              <span />
              <Button onClick={() => setStep(3)}>
                Continue <ArrowRight />
              </Button>
            </div>
          </div>
        )}

        {step === 3 && workspaceId && <FirstProjectStep workspaceId={workspaceId} onBack={() => setStep(2)} onDone={finish} />}
      </div>

      {/* Every step is skippable; without a workspace, finish() lands on /dashboard. */}
      <p className="mt-4 text-center text-sm text-muted-foreground">
        <button type="button" className="font-semibold hover:text-foreground" onClick={() => (step === 2 ? setStep(3) : finish())}>
          Skip for now
        </button>
      </p>
    </div>
  );
}

function FirstProjectStep({ workspaceId, onBack, onDone }: { workspaceId: string; onBack: () => void; onDone: (projectId?: string) => void }) {
  const [template, setTemplate] = React.useState<ProjectTemplate | null>(null);
  const [plan, setPlan] = React.useState<Plan | null>(null);
  const form = useForm({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: "", competitionName: "", category: "", organizer: "", description: "",
      icon: "🏆", color: "violet" as string, registrationDeadline: "", submissionDeadline: "", status: "planning" as string,
    },
  });
  const { errors, isSubmitting } = form.formState;
  const onSubmit = form.handleSubmit(async (values) => {
    const res = plan
      ? await createProjectWithPlanAction(workspaceId, values, planToRows(plan, values.submissionDeadline || null))
      : await createProjectAction(workspaceId, values);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Project created — time to add tasks!");
    onDone(res.data.id);
  });
  return (
    <form onSubmit={onSubmit} noValidate>
      <h1 className="text-xl font-extrabold tracking-tight">Project kompetisi pertamamu</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">Pilih template sebagai titik awal, atau mulai dari nol. Semuanya bisa diedit nanti.</p>
      <div className="mb-5">
        <TemplatePicker value={template?.id ?? null} onChange={(id) => {
          const selected = PROJECT_TEMPLATES.find((item) => item.id === id) ?? null;
          setTemplate(selected);
          setPlan(selected ? planFromTemplate(selected) : null);
        }} />
      </div>
      <div className="flex flex-col gap-4">
        <Field label="Project name" htmlFor="ob-name" error={errors.name?.message}>
          <Input id="ob-name" autoFocus placeholder="GEMASTIK XIX — Pengembangan Bisnis TIK" aria-invalid={!!errors.name} {...form.register("name")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="ob-cat" optional>
            <Input id="ob-cat" list="ob-categories" placeholder="Business Plan" {...form.register("category")} />
            <datalist id="ob-categories">{COMPETITION_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Submission deadline" htmlFor="ob-sub" optional error={errors.submissionDeadline?.message}>
            <Input id="ob-sub" type="datetime-local" {...form.register("submissionDeadline")} />
          </Field>
        </div>
        {plan && <div className="mt-2"><h2 className="mb-2 text-sm font-bold">Rencana project dari template</h2><PlanEditor plan={plan} onChange={setPlan} submissionDate={form.watch("submissionDeadline") || null} /></div>}
      </div>
      <div className="mt-8 flex justify-between gap-2">
        <Button type="button" variant="ghost" onClick={onBack}><ArrowLeft /> Back</Button>
        <Button type="submit" loading={isSubmitting}>Create project <ArrowRight /></Button>
      </div>
    </form>
  );
}
