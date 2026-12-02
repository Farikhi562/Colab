"use client";

import * as React from "react";
import { Flag, ListChecks, Package, Plus, X } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { PROJECT_TEMPLATES, shiftDate, type ProjectTemplate } from "@/lib/templates";
import type { TaskPriority } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PlanItem {
  key: string;
  title: string;
  offsetDays: number;
  include: boolean;
}
export interface PlanTask extends PlanItem {
  priority: TaskPriority;
}
export interface PlanStage extends PlanItem {
  tasks: PlanTask[];
}
export interface Plan {
  stages: PlanStage[];
  deliverables: PlanItem[];
}

let seq = 0;
const k = () => `p${++seq}`;

export function planFromTemplate(t: ProjectTemplate): Plan {
  return {
    stages: t.stages.map((s) => ({
      key: k(), title: s.name, offsetDays: s.offsetDays, include: true,
      tasks: s.tasks.map((x) => ({ key: k(), title: x.title, offsetDays: s.offsetDays, include: true, priority: x.priority ?? "medium" })),
    })),
    deliverables: t.deliverables.map((d) => ({ key: k(), title: d.title, offsetDays: d.offsetDays, include: true })),
  };
}

/** Convert the edited plan into rows. Dates are relative to the submission date (if any). */
export function planToRows(plan: Plan, submissionDate: string | null) {
  const due = (offset: number) => (submissionDate ? shiftDate(submissionDate, offset) : null);
  const stages = plan.stages.filter((s) => s.include && s.title.trim());
  return {
    milestones: stages.map((s) => ({ title: s.title.trim(), dueDate: due(s.offsetDays) })),
    tasks: stages.flatMap((s) => s.tasks.filter((t) => t.include && t.title.trim()).map((t) => ({ title: t.title.trim(), priority: t.priority, dueDate: due(s.offsetDays) }))),
    deliverables: plan.deliverables.filter((d) => d.include && d.title.trim()).map((d) => ({ title: d.title.trim(), dueDate: due(d.offsetDays) })),
  };
}

export function TemplatePicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Choose a starting point">
      {[...PROJECT_TEMPLATES, null].map((t) => {
        const id = t?.id ?? null;
        const active = value === id;
        return (
          <button
            key={id ?? "blank"}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(id)}
            className={cn(
              "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition",
              active ? "border-primary bg-primary-soft/60 shadow-ring" : "bg-card hover:border-[#d6d0ef] hover:bg-muted/40",
            )}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-xl ring-1 ring-border" aria-hidden>{t?.emoji ?? "✏️"}</span>
            <span className="min-w-0">
              <span className="block text-sm font-bold">{t?.name ?? "Blank project"}</span>
              <span className="block text-xs text-muted-foreground">{t?.blurb ?? "Start empty and add your own milestones, deliverables and tasks."}</span>
              {t && (
                <span className="mt-1 block text-[11px] font-semibold text-primary">
                  {t.stages.length} milestones · {t.deliverables.length} deliverables · {t.stages.reduce((n, s) => n + s.tasks.length, 0)} tasks
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Row({
  item, onChange, onRemove, dueLabel, label, children,
}: { item: PlanItem; onChange: (p: Partial<PlanItem>) => void; onRemove: () => void; dueLabel: string | null; label: string; children?: React.ReactNode }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-lg px-1.5 py-1", !item.include && "opacity-55")}>
      <input type="checkbox" checked={item.include} onChange={(e) => onChange({ include: e.target.checked })} aria-label={`Include ${label}: ${item.title}`} className="size-4 shrink-0 accent-[#6b5ae3]" />
      <input
        value={item.title}
        onChange={(e) => onChange({ title: e.target.value })}
        aria-label={`${label} title`}
        maxLength={160}
        className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 text-sm hover:border-input focus-visible:border-primary focus-visible:bg-card focus-visible:ring-0 focus-visible:ring-offset-0"
      />
      {children}
      {dueLabel && <span className="hidden shrink-0 text-xs font-semibold text-muted-foreground sm:inline">{dueLabel}</span>}
      <button type="button" onClick={onRemove} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={`Remove ${label}`}><X className="size-3.5" /></button>
    </div>
  );
}

export function PlanEditor({ plan, onChange, submissionDate }: { plan: Plan; onChange: (p: Plan) => void; submissionDate: string | null }) {
  const due = (offset: number) => (submissionDate ? formatDate(shiftDate(submissionDate, offset), "d MMM") : null);
  const setStage = (key: string, p: Partial<PlanStage>) => onChange({ ...plan, stages: plan.stages.map((s) => (s.key === key ? { ...s, ...p } : s)) });
  const setTask = (stageKey: string, key: string, p: Partial<PlanTask>) =>
    onChange({ ...plan, stages: plan.stages.map((s) => (s.key === stageKey ? { ...s, tasks: s.tasks.map((t) => (t.key === key ? { ...t, ...p } : t)) } : s)) });
  const counts = planToRows(plan, submissionDate);

  return (
    <div className="flex flex-col gap-5">
      <p className="rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        Everything here is a suggestion: untick, rename or add items. {submissionDate ? "Dates are counted back from your submission deadline." : "Add a submission deadline on the previous step to get suggested dates."}
        <span className="mt-1 block font-semibold text-foreground">Will create {counts.milestones.length} milestones, {counts.deliverables.length} deliverables and {counts.tasks.length} tasks.</span>
      </p>

      <section>
        <h3 className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold"><Flag className="size-4 text-primary" /> Stages → milestones & tasks</h3>
        <div className="flex flex-col gap-2">
          {plan.stages.map((s) => (
            <div key={s.key} className="rounded-xl border bg-card p-1.5">
              <Row item={s} label="Milestone" dueLabel={due(s.offsetDays)} onChange={(p) => setStage(s.key, p)} onRemove={() => onChange({ ...plan, stages: plan.stages.filter((x) => x.key !== s.key) })} />
              {s.include && (
                <div className="ml-6 border-l pl-2">
                  {s.tasks.map((t) => (
                    <Row key={t.key} item={t} label="Task" dueLabel={null} onChange={(p) => setTask(s.key, t.key, p)} onRemove={() => setStage(s.key, { tasks: s.tasks.filter((x) => x.key !== t.key) })}>
                      <select
                        value={t.priority}
                        onChange={(e) => setTask(s.key, t.key, { priority: e.target.value as TaskPriority })}
                        aria-label="Task priority"
                        className="h-7 shrink-0 rounded-md border border-input bg-card px-1 text-xs"
                      >
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </Row>
                  ))}
                  <button
                    type="button"
                    onClick={() => setStage(s.key, { tasks: [...s.tasks, { key: k(), title: "", offsetDays: s.offsetDays, include: true, priority: "medium" }] })}
                    className="ml-1.5 mt-0.5 inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-semibold text-muted-foreground hover:text-primary"
                  >
                    <ListChecks className="size-3.5" /> Add task
                  </button>
                </div>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => onChange({ ...plan, stages: [...plan.stages, { key: k(), title: "", offsetDays: 0, include: true, tasks: [] }] })}
            className="inline-flex w-fit items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-primary-soft"
          >
            <Plus className="size-3.5" /> Add milestone
          </button>
        </div>
      </section>

      <section>
        <h3 className="mb-1.5 flex items-center gap-1.5 text-[13px] font-bold"><Package className="size-4 text-primary" /> Deliverables</h3>
        <div className="rounded-xl border bg-card p-1.5">
          {plan.deliverables.map((d) => (
            <Row
              key={d.key}
              item={d}
              label="Deliverable"
              dueLabel={due(d.offsetDays)}
              onChange={(p) => onChange({ ...plan, deliverables: plan.deliverables.map((x) => (x.key === d.key ? { ...x, ...p } : x)) })}
              onRemove={() => onChange({ ...plan, deliverables: plan.deliverables.filter((x) => x.key !== d.key) })}
            />
          ))}
          <button
            type="button"
            onClick={() => onChange({ ...plan, deliverables: [...plan.deliverables, { key: k(), title: "", offsetDays: -1, include: true }] })}
            className="ml-1 mt-0.5 inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-semibold text-muted-foreground hover:text-primary"
          >
            <Plus className="size-3.5" /> Add deliverable
          </button>
        </div>
      </section>
    </div>
  );
}
