// Pure definitions shared by the server action and the UI.
import { z } from "zod";
import { TASK_PRIORITY_KEYS } from "@/lib/constants";
import type { AiPreferences, TaskPriority } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { isDate, MAX_PROPOSALS } from "@/features/mission-control/schema";

export const MAX_MESSAGE = 6000;
export const MAX_HISTORY = 8;

export const INTENTS = ["chat", "plan_day", "breakdown", "write", "brainstorm", "explain", "pitch", "workload", "decide"] as const;
export type Intent = (typeof INTENTS)[number];

export const TONES = {
  auto: "Gaya: otomatis",
  professional: "Professional",
  academic: "Academic",
  friendly: "Friendly",
  concise: "Concise",
  persuasive: "Persuasive",
} as const;
export type Tone = keyof typeof TONES;

/** Quick actions. `{topic}` is replaced with whatever the user has typed, if anything. */
export const QUICK_ACTIONS: { intent: Intent; label: string; hint: string; emoji: string; empty: string; topic: string }[] = [
  { intent: "plan_day", label: "Plan My Day", hint: "Susun rencana hari ini", emoji: "🌤️", empty: "Susun rencana hari ini berdasarkan task dan deadline-ku.", topic: "Susun rencana hari ini. Catatan tambahanku: {topic}" },
  { intent: "breakdown", label: "Break Down My Task", hint: "Pecah jadi langkah kecil", emoji: "🧩", empty: "Pecah task-ku yang paling mendesak jadi langkah-langkah kecil.", topic: "Pecah ini jadi langkah-langkah kecil: {topic}" },
  { intent: "write", label: "Help Me Write", hint: "Proposal, email, pesan tim", emoji: "✍️", empty: "Aku butuh bantuan menulis. Tawarkan opsi yang paling relevan dan tanyakan satu hal yang perlu kamu tahu.", topic: "Bantu aku menulis: {topic}" },
  { intent: "brainstorm", label: "Brainstorm Ideas", hint: "Ide dan problem statement", emoji: "💡", empty: "Brainstorm ide untuk kompetisiku.", topic: "Brainstorm ide tentang: {topic}" },
  { intent: "explain", label: "Explain This", hint: "Jelaskan dengan simpel", emoji: "📚", empty: "Aku mau dijelaskan sesuatu. Tanyakan topiknya dengan singkat.", topic: "Jelaskan ini dengan contoh praktis: {topic}" },
  { intent: "pitch", label: "Prepare My Pitch", hint: "Script dan latihan juri", emoji: "🎤", empty: "Bantu siapkan pitch: kerangka script dan 5 pertanyaan juri yang mungkin muncul.", topic: "Bantu siapkan pitch untuk: {topic}" },
  { intent: "workload", label: "Analyze My Workload", hint: "Cek beban dan progres", emoji: "📊", empty: "Analisis beban kerjaku, progres seminggu terakhir, dan apa yang perlu dikerjakan berikutnya.", topic: "Analisis beban kerjaku. Fokus: {topic}" },
  { intent: "decide", label: "Help Me Decide", hint: "Bandingkan pilihan", emoji: "⚖️", empty: "Bantu aku memutuskan task mana yang harus diprioritaskan, beserta trade-off-nya.", topic: "Bantu aku memutuskan: {topic}" },
];

export const aiPreferencesSchema = z
  .object({
    language: z.enum(["auto", "id", "en"]).default("auto"),
    style: z.enum(["auto", "simple", "step", "detailed"]).default("auto"),
    level: z.enum(["auto", "beginner", "intermediate", "advanced"]).default("auto"),
    interests: z.string().trim().max(200).default(""),
    goals: z.string().trim().max(200).default(""),
  })
  .strict();

export const readPreferences = (value: unknown): AiPreferences => aiPreferencesSchema.safeParse(value ?? {}).data ?? aiPreferencesSchema.parse({});

export const companionInputSchema = z.object({
  /** One per submission, so a double send cannot be charged twice. */
  requestId: uuid.optional(),
  intent: z.enum(INTENTS),
  tone: z.enum(Object.keys(TONES) as [Tone, ...Tone[]]).default("auto"),
  projectId: uuid.nullable(),
  message: z.string().trim().min(2, "Tulis sesuatu dulu ya").max(MAX_MESSAGE, `Maksimal ${MAX_MESSAGE} karakter`),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(1500) })).max(MAX_HISTORY).default([]),
});

export type Turn = { role: "user" | "assistant"; text: string };

/**
 * Recent turns for context. Earlier copies of the same question (and their
 * answers) are left out, so repeating a request can hit the 5-minute cache.
 */
export function recentHistory(turns: Turn[], next: string): Turn[] {
  const kept: Turn[] = [];
  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i]!;
    if (turn.role === "user" && turn.text === next.slice(0, 1500)) {
      if (turns[i + 1]?.role === "assistant") i++;
      continue;
    }
    kept.push({ role: turn.role, text: turn.text.slice(0, 1500) });
  }
  return kept.slice(-MAX_HISTORY);
}

export const COMPANION_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          priority: { type: "string", enum: TASK_PRIORITY_KEYS },
          dueDate: { type: "string" },
          effort: { type: "string" },
          dependsOn: { type: "string" },
          projectRef: { type: "string" },
          assigneeRef: { type: "string" },
        },
        required: ["title", "description", "priority", "dueDate", "effort", "dependsOn", "projectRef", "assigneeRef"],
      },
    },
  },
  required: ["reply", "tasks"],
};

const text = z.string().default("");
const replySchema = z.object({
  reply: z.string().min(1),
  tasks: z
    .array(
      z.object({
        title: text,
        description: text,
        priority: z.enum(["low", "medium", "high"]).catch("medium"),
        dueDate: text,
        effort: text,
        dependsOn: text,
        projectRef: text,
        assigneeRef: text,
      }),
    )
    .default([]),
});

export interface CompanionProposal {
  title: string;
  description: string;
  priority: TaskPriority;
  projectId: string | null;
  assigneeId: string | null;
  dueDate: string | null;
}

export interface CompanionReply {
  reply: string;
  proposals: CompanionProposal[];
}

export interface Targets {
  /** Fixed project when one is selected. */
  projectId: string | null;
  projects: Map<string, string>;
  members: Map<string, string>;
  userId: string;
}

/** Maps refs back to real ids. Anything the model made up is dropped. */
export function resolveReply(raw: string, targets: Targets, today: string): CompanionReply | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = replySchema.safeParse(json);
  if (!parsed.success) return null;
  return {
    reply: parsed.data.reply.slice(0, 8000),
    proposals: parsed.data.tasks
      .filter((t) => t.title.trim())
      .slice(0, MAX_PROPOSALS)
      .map((t) => {
        const extra = [t.effort && `Estimasi: ${t.effort}`, t.dependsOn && `Setelah: ${t.dependsOn}`].filter(Boolean).join(" · ");
        return {
          title: t.title.trim().slice(0, 200),
          description: [t.description, extra].filter(Boolean).join("\n").slice(0, 1000),
          priority: t.priority,
          projectId: targets.projectId ?? targets.projects.get(t.projectRef) ?? null,
          // In personal mode a task is the user's own unless the model says otherwise.
          assigneeId: targets.members.get(t.assigneeRef) ?? (targets.projectId ? null : targets.userId),
          dueDate: isDate(t.dueDate) && t.dueDate >= today ? t.dueDate : null,
        };
      }),
  };
}
