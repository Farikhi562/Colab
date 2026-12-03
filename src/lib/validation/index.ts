import { z } from "zod";

// Default validation messages (those without a custom text) in Indonesian.
z.config(z.locales.id());
import { COLOR_KEYS, DELIVERABLE_STATUS_KEYS, MILESTONE_STATUS_KEYS, RESOURCE_CATEGORY_KEYS, PROJECT_STATUS_KEYS, TASK_PRIORITY_KEYS, TASK_STATUS_KEYS } from "@/lib/constants";

/** Optional text field: trims, turns "" into null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const dateOnly = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Tanggal tidak valid");

const dateTimeLocal = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v), "Tanggal & waktu tidak valid");

export const uuid = z.string().uuid("ID tidak valid");

// ─── Auth ──────────────────────────────────────────────────────────────────
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Masukkan email yang valid"),
  password: z.string().min(1, "Kata sandi wajib diisi"),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Nama terlalu pendek").max(80, "Maksimal 80 karakter"),
  email: z.string().trim().toLowerCase().email("Masukkan email yang valid"),
  password: z
    .string()
    .min(8, "Minimal 8 karakter")
    .max(72, "Maksimal 72 karakter")
    .regex(/[A-Za-z]/, "Sertakan minimal satu huruf")
    .regex(/\d/, "Sertakan minimal satu angka"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Masukkan email yang valid"),
});

export const resetPasswordSchema = z
  .object({ password: registerSchema.shape.password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Kata sandi tidak sama", path: ["confirm"] });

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
    .refine((v) => v === null || /^https?:\/\//.test(v), "Harus berupa URL"),
});

// ─── Workspace ─────────────────────────────────────────────────────────────
export const workspaceSchema = z.object({
  name: z.string().trim().min(2, "Minimal 2 karakter").max(60, "Maksimal 60 karakter"),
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
    .refine((v) => v === null || z.string().email().safeParse(v).success, "Masukkan email yang valid"),
  expiresInHours: z.coerce.number().int().min(1).max(720),
});

// ─── Projects ──────────────────────────────────────────────────────────────
export const projectSchema = z
  .object({
    name: z.string().trim().min(2, "Minimal 2 karakter").max(100, "Maksimal 100 karakter"),
    competitionName: optionalText(120),
    category: optionalText(80),
    organizer: optionalText(120),
    description: optionalText(2000),
    // Omitted means "leave as it is".
    competitionInfo: z.string().trim().max(8000, "Maksimal 8000 karakter").optional(),
    icon: z.string().trim().min(1).max(16),
    color: z.enum(COLOR_KEYS as [string, ...string[]]),
    registrationDeadline: dateTimeLocal,
    submissionDeadline: dateTimeLocal,
    status: z.enum(PROJECT_STATUS_KEYS as [string, ...string[]]),
  })
  .refine(
    (v) => !v.registrationDeadline || !v.submissionDeadline || v.registrationDeadline <= v.submissionDeadline,
    { message: "Pendaftaran harus ditutup sebelum pengumpulan", path: ["submissionDeadline"] },
  );

// ─── Milestones ────────────────────────────────────────────────────────────
export const milestoneSchema = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi").max(120, "Maksimal 120 karakter"),
  description: optionalText(1000),
  dueDate: dateOnly,
  status: z.enum(MILESTONE_STATUS_KEYS as [string, ...string[]]),
});

// ─── Tasks ─────────────────────────────────────────────────────────────────
export const taskSchema = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi").max(200, "Maksimal 200 karakter"),
  description: optionalText(5000),
  assigneeId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && v !== "unassigned" ? v : null))
    .refine((v) => v === null || uuid.safeParse(v).success, "Penanggung jawab tidak valid"),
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
  body: z.string().trim().min(1, "Tulis sesuatu dulu").max(2000, "Maksimal 2000 karakter"),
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
    .pipe(z.string().min(1, "Nama wajib diisi").max(40, "Maksimal 40 karakter").regex(/^[a-z0-9][a-z0-9-]*$/, "Pakai huruf, angka, dan tanda hubung")),
  description: optionalText(280),
});

export const sendMessageSchema = z.object({
  channelId: uuid,
  body: z.string().trim().min(1, "Pesan kosong").max(4000, "Maksimal 4000 karakter"),
  replyToId: uuid.nullable().optional().transform((v) => v ?? null),
  mentionIds: z.array(uuid).max(50).default([]),
});

export const editMessageSchema = z.object({
  messageId: uuid,
  body: z.string().trim().min(1, "Pesan kosong").max(4000, "Maksimal 4000 karakter"),
  mentionIds: z.array(uuid).max(50).default([]),
});

export const messageToTaskSchema = taskSchema.extend({
  messageId: uuid,
  projectId: z.string().min(1, "Pilih proyek").pipe(uuid),
});

export const searchMessagesSchema = z.object({
  workspaceId: uuid,
  query: z.string().trim().min(2, "Ketik minimal 2 karakter").max(100),
  channelId: uuid.nullable().optional(),
});

// ─── P05: resources & deliverables ─────────────────────────────────────────

const optionalUuid = uuid.nullable().optional().transform((v) => v ?? null);

export const safeUrl = z
  .string()
  .trim()
  .max(2048, "URL terlalu panjang")
  .refine((v) => {
    try {
      const u = new URL(v);
      return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Masukkan tautan http(s) yang valid, mis. https://figma.com/…");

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
  title: z.string().trim().max(160, "Maksimal 160 karakter").optional().default(""),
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
  title: z.string().trim().min(1, "Judul wajib diisi").max(160, "Maksimal 160 karakter"),
  description: optionalText(1000),
  category: resourceCategorySchema,
});

export const deliverableSchema = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi").max(160, "Maksimal 160 karakter"),
  description: optionalText(4000),
  assigneeId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && v !== "unassigned" ? v : null))
    .refine((v) => v === null || uuid.safeParse(v).success, "Penanggung jawab tidak valid"),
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
