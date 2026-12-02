import type { Deliverable, DeliverableStatus } from "./types";

export interface Readiness {
  total: number;
  byStatus: Record<DeliverableStatus, number>;
  ready: number;
  /** (approved + submitted) / total × 100, rounded; 0 when there are no deliverables. */
  percent: number;
  overdue: number;
  needsReview: number;
}

/** Done for readiness purposes: approved or already submitted. */
export const isReady = (d: Pick<Deliverable, "status">) => d.status === "approved" || d.status === "submitted";

export function isDeliverableOverdue(d: Pick<Deliverable, "status" | "due_at">, now = new Date()) {
  return Boolean(d.due_at) && !isReady(d) && new Date(d.due_at as string).getTime() < now.getTime();
}

export function computeReadiness(items: Pick<Deliverable, "status" | "due_at">[], now = new Date()): Readiness {
  const byStatus: Record<DeliverableStatus, number> = { not_started: 0, in_progress: 0, in_review: 0, approved: 0, submitted: 0 };
  let overdue = 0;
  for (const d of items) {
    byStatus[d.status]++;
    if (isDeliverableOverdue(d, now)) overdue++;
  }
  const ready = byStatus.approved + byStatus.submitted;
  return {
    total: items.length,
    byStatus,
    ready,
    percent: items.length === 0 ? 0 : Math.round((ready / items.length) * 100),
    overdue,
    needsReview: byStatus.in_review,
  };
}
