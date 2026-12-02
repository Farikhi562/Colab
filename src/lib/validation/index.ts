import { z } from "zod";
import { COLOR_KEYS, DELIVERABLE_STATUS_KEYS, MILESTONE_STATUS_KEYS, RESOURCE_CATEGORY_KEYS, PROJECT_STATUS_KEYS, TASK_PRIORITY_KEYS, TASK_STATUS_KEYS } from "@/lib/constants";

/** Optional text field: trims, turns "" into null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Max ${max} characters`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const dateOnly = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date");

const dateTimeLocal = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v), "Invalid date & time");

export const uuid = z.string().uuid("Invalid id");

// ─── Auth ──────────────────────────────────────────────────────────────────
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Name is too short").max(80, "Max 80 characters"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z
    .string()
    .min(8, "At least 8 characters")
    .max(72, "Max 72 characters")
    .regex(/[A-Za-z]/, "Include at least one letter")
    .regex(/\d/, "Include at least one number"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
});

export const resetPasswordSchema = z
  .object({ password: registerSchema.shape.password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

// ─── Profile ───────────────────────────────────────────────────────────────
export const profileSchema = z.object({
  fullName: registerSchema.shape.fullName,
  avatarUrl: z
    .string()
    .trim()
    .max(1024)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^https?:\/\//.test(v), "Must be a URL"),
});

// ─── Workspace ─────────────────────────────────────────────────────────────
export const workspaceSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(60, "Max 60 characters"),
  description: optionalText(280),
  icon: z.string().trim().min(1).max(16),
  color: z.enum(COLOR_KEYS as [string, ...string[]]),
});

export const inviteSchema = z.object({
  workspaceId: uuid,
  role: z.enum(["admin", "member"]),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || z.string().email().safeParse(v).success, "Enter a valid email"),
  expiresInHours: z.coerce.number().int().min(1).max(720),
});

// ─── Projects ──────────────────────────────────────────────────────────────
export const projectSchema = z
  .object({
    name: z.string().trim().min(2, "At least 2 characters").max(100, "Max 100 characters"),
    competitionName: optionalText(120),
    category: optionalText(80),
    organizer: optionalText(120),
    description: optionalText(2000),
    icon: z.string().trim().min(1).max(16),
    color: z.enum(COLOR_KEYS as [string, ...string[]]),
    registrationDeadline: dateTimeLocal,
    submissionDeadline: dateTimeLocal,
    status: z.enum(PROJECT_STATUS_KEYS as [string, ...string[]]),
  })
  .refine(
    (v) => !v.registrationDeadline || !v.submissionDeadline || v.registrationDeadline <= v.submissionDeadline,
    { message: "Registration must close before submission", path: ["submissionDeadline"] },
  );

// ─── Milestones ────────────────────────────────────────────────────────────
export const milestoneSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120, "Max 120 characters"),
  description: optionalText(1000),
  dueDate: dateOnly,
  status: z.enum(MILESTONE_STATUS_KEYS as [string, ...string[]]),
});

// ─── Tasks ─────────────────────────────────────────────────────────────────
export const taskSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200, "Max 200 characters"),
  description: optionalText(5000),
  assigneeId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && v !== "unassigned" ? v : null))
    .refine((v) => v === null || uuid.safeParse(v).success, "Invalid assignee"),
  priority: z.enum(TASK_PRIORITY_KEYS as [string, ...string[]]),
  status: z.enum(TASK_STATUS_KEYS as [string, ...string[]]),
  dueDate: dateOnly,
});

export const taskPatchSchema = taskSchema.partial();

export const moveTaskSchema = z.object({
  taskId: uuid,
  status: z.enum(TASK_STATUS_KEYS as [string, ...string[]]),
  position: z.number().finite(),
});

export const commentSchema = z.object({
  taskId: uuid,
  body: z.string().trim().min(1, "Write something first").max(2000, "Max 2000 characters"),
  mentionIds: z.array(uuid).max(50).default([]),
});

export type LoginInput = z.input<typeof loginSchema>;
export type RegisterInput = z.input<typeof registerSchema>;
export type WorkspaceInput = z.input<typeof workspaceSchema>;
export type ProjectInput = z.input<typeof projectSchema>;
export type MilestoneInput = z.input<typeof milestoneSchema>;
export type TaskInput = z.input<typeof taskSchema>;

// ─── P02: chat ─────────────────────────────────────────────────────────────
export const channelSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/^#/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""))
    .pipe(z.string().min(1, "Name is required").max(40, "Max 40 characters").regex(/^[a-z0-9][a-z0-9-]*$/, "Use letters, numbers and dashes")),
  description: optionalText(280),
});

export const sendMessageSchema = z.object({
  channelId: uuid,
  body: z.string().trim().min(1, "Message is empty").max(4000, "Max 4000 characters"),
  replyToId: uuid.nullable().optional().transform((v) => v ?? null),
  mentionIds: z.array(uuid).max(50).default([]),
});

export const editMessageSchema = z.object({
  messageId: uuid,
  body: z.string().trim().min(1, "Message is empty").max(4000, "Max 4000 characters"),
  mentionIds: z.array(uuid).max(50).default([]),
});

export const messageToTaskSchema = taskSchema.extend({
  messageId: uuid,
  projectId: z.string().min(1, "Choose a project").pipe(uuid),
});

export const searchMessagesSchema = z.object({
  workspaceId: uuid,
  query: z.string().trim().min(2, "Type at least 2 characters").max(100),
  channelId: uuid.nullable().optional(),
});

// ─── P05: resources & deliverables ─────────────────────────────────────────

const optionalUuid = uuid.nullable().optional().transform((v) => v ?? null);

export const safeUrl = z
  .string()
  .trim()
  .max(2048, "URL is too long")
  .refine((v) => {
    try {
      const u = new URL(v);
      return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Enter a valid http(s) link, e.g. https://figma.com/…");

export const resourceCategorySchema = z.enum(RESOURCE_CATEGORY_KEYS as [string, ...string[]]);

export const prepareUploadSchema = z.object({
  projectId: uuid,
  fileName: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
  mimeType: z.string().max(200).optional().default(""),
});

export const registerFileSchema = z.object({
  projectId: uuid,
  taskId: optionalUuid,
  deliverableId: optionalUuid,
  path: z.string().min(10).max(400),
  fileName: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(160),
  category: resourceCategorySchema.default("other"),
  description: optionalText(1000),
});

export const linkSchema = z.object({
  // Optional: falls back to the link's hostname.
  title: z.string().trim().max(160, "Max 160 characters").optional().default(""),
  url: safeUrl,
  description: optionalText(1000),
  category: resourceCategorySchema,
});

export const addLinkSchema = linkSchema.extend({
  projectId: uuid,
  taskId: optionalUuid,
  deliverableId: optionalUuid,
});

export const resourceEditSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160, "Max 160 characters"),
  description: optionalText(1000),
  category: resourceCategorySchema,
});

export const deliverableSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160, "Max 160 characters"),
  description: optionalText(4000),
  assigneeId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && v !== "unassigned" ? v : null))
    .refine((v) => v === null || uuid.safeParse(v).success, "Invalid assignee"),
  dueAt: dateTimeLocal,
  status: z.enum(DELIVERABLE_STATUS_KEYS.filter((s) => s !== "submitted") as [string, ...string[]]),
});

export const reviewerNotesSchema = z.object({ notes: optionalText(4000) });

export type DeliverableInput = z.input<typeof deliverableSchema>;

export const projectPlanSchema = z.object({
  milestones: z.array(z.object({ title: z.string().trim().min(1).max(120), dueDate: dateOnly })).max(30),
  deliverables: z.array(z.object({ title: z.string().trim().min(1).max(160), dueDate: dateOnly })).max(40),
  tasks: z.array(z.object({ title: z.string().trim().min(1).max(200), priority: z.enum(TASK_PRIORITY_KEYS as [string, ...string[]]), dueDate: dateOnly })).max(80),
});
