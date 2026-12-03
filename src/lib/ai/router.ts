import "server-only";
import { askGemini } from "./gemini";
import { askOpenAiCompatible, type TextProvider } from "./openai-compatible";
import type { ProviderResult } from "./types";

// One place that decides which provider answers. Credits are charged by the
// caller around the whole call, so a fallback never costs a second credit.
type Name = "gemini" | "groq" | "openrouter";

export interface AiRequest {
  /** A string, or content parts when images or documents are attached. */
  input: string | object[];
  system: string;
  schema: object;
  /** Which provider to try first for text. */
  prefer: "gemini" | "groq";
  maxTokens?: number;
  /** Per attempt. */
  timeoutMs?: number;
  /** For all attempts together. */
  deadlineMs?: number;
  /** Rejecting an answer moves on to the next provider. */
  accept?: (text: string) => boolean;
}

const env = (name: string) => process.env[name]?.trim() || "";
const groqModel = () => env("GROQ_MODEL") || "openai/gpt-oss-120b";

const configured: Record<Name, () => boolean> = {
  gemini: () => Boolean(env("GEMINI_API_KEY")),
  groq: () => Boolean(env("GROQ_API_KEY")),
  openrouter: () => Boolean(env("OPENROUTER_API_KEY") && env("OPENROUTER_MODEL")),
};

/** Images and documents only ever go to Gemini. */
export function providerOrder(prefer: "gemini" | "groq", multimodal: boolean): Name[] {
  const order: Name[] = multimodal ? ["gemini"] : prefer === "groq" ? ["groq", "gemini", "openrouter"] : ["gemini", "groq", "openrouter"];
  return order.filter((name) => configured[name]());
}

export const isAiConfigured = (multimodal = false) => providerOrder("gemini", multimodal).length > 0;

/** Part of response cache keys. */
export const modelsKey = () => [env("GEMINI_MODEL"), env("GROQ_MODEL"), env("OPENROUTER_MODEL")].join("|");

function textProvider(name: "groq" | "openrouter"): TextProvider {
  return name === "groq"
    ? { name, url: "https://api.groq.com/openai/v1/chat/completions", key: env("GROQ_API_KEY"), model: groqModel() }
    : { name, url: "https://openrouter.ai/api/v1/chat/completions", key: env("OPENROUTER_API_KEY"), model: env("OPENROUTER_MODEL") };
}

const defaultMaxTokens = () => {
  const value = Number(process.env.AI_MAX_OUTPUT_TOKENS);
  return Number.isInteger(value) && value >= 256 ? Math.min(value, 4000) : 1200;
};

/** Each configured, compatible provider is tried once. */
export async function askAI(request: AiRequest): Promise<ProviderResult> {
  const multimodal = Array.isArray(request.input) && request.input.some((p) => (p as { type?: string }).type !== "text");
  const order = providerOrder(request.prefer, multimodal);
  if (!order.length) return { ok: false, error: "AI belum diaktifkan di server." };

  const { system, schema, timeoutMs = 25_000, deadlineMs = 55_000 } = request;
  const maxTokens = request.maxTokens ?? defaultMaxTokens();
  const text = typeof request.input === "string" ? request.input : request.input.map((p) => (p as { text?: string }).text ?? "").join("\n");
  const end = Date.now() + deadlineMs;
  const failures: Extract<ProviderResult, { ok: false }>[] = [];

  for (const name of order) {
    const remaining = end - Date.now();
    if (remaining < 4000) break;
    const attempt = Math.min(timeoutMs, remaining);
    let result: ProviderResult =
      name === "gemini"
        ? await askGemini(request.input, { system, schema, maxTokens, timeoutMs: attempt })
        : await askOpenAiCompatible(textProvider(name), { system, schema, input: text, maxTokens, timeoutMs: attempt });
    if (result.ok && request.accept && !request.accept(result.text)) {
      result = { ok: false, error: "Format jawaban AI tidak terbaca. Coba lagi ya." };
    }
    if (result.ok) return result;
    failures.push(result);
  }

  if (failures.length === 1) return failures[0]!;
  const quota = failures.length > 0 && failures.every((f) => f.quota);
  return {
    ok: false,
    quota,
    error: quota ? "Kuota AI lagi habis. Coba lagi sebentar ya." : "Semua layanan AI lagi bermasalah. Coba lagi sebentar ya. Kreditmu tidak terpotong.",
  };
}
