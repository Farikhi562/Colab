import "server-only";
import { logUsage, type ProviderResult } from "./types";

// Groq and OpenRouter share the chat completions shape. Text only.
export interface TextProvider {
  name: "groq" | "openrouter";
  url: string;
  key: string;
  model: string;
}

export interface TextRequest {
  system: string;
  input: string;
  schema: object;
  maxTokens: number;
  timeoutMs: number;
}

/** Strict structured output needs every object closed with all keys required. */
export function strictSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictSchema);
  if (typeof node !== "object" || node === null) return node;
  const copy = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, strictSchema(v)])) as Record<string, unknown>;
  if (copy.type === "object" && copy.properties) {
    copy.additionalProperties = false;
    copy.required = Object.keys(copy.properties as object);
  }
  return copy;
}

export async function askOpenAiCompatible(provider: TextProvider, request: TextRequest): Promise<ProviderResult> {
  const groq = provider.name === "groq";
  const reasoning = groq && provider.model.startsWith("openai/gpt-oss");
  // Reasoning tokens count against the cap; the cap also counts against Groq's
  // tokens-per-minute budget, so keep it modest.
  const cap = Math.min(request.maxTokens + (reasoning ? 1000 : 0), 4000);
  const started = Date.now();
  const log = (status: string, tokens?: number) => logUsage(provider.name, provider.model, status, started, tokens);
  try {
    const res = await fetch(provider.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${provider.key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(request.timeoutMs),
      body: JSON.stringify({
        model: provider.model,
        messages: [
          { role: "system", content: `${request.system}\nReply with a single JSON object that matches the response schema.` },
          { role: "user", content: request.input },
        ],
        response_format: { type: "json_schema", json_schema: { name: "reply", strict: groq, schema: groq ? strictSchema(request.schema) : request.schema } },
        max_completion_tokens: cap,
        ...(reasoning ? { reasoning_effort: "low", include_reasoning: false } : {}),
      }),
    });
    if (!res.ok) {
      // Status only: error bodies can echo request content.
      log(`http_${res.status}`);
      if (res.status === 429) return { ok: false, quota: true, error: "Kuota AI lagi habis. Coba lagi sebentar ya." };
      return { ok: false, error: "AI lagi bermasalah. Coba lagi sebentar ya." };
    }
    const body = (await res.json()) as {
      choices?: { finish_reason?: string; message?: { content?: string | null } }[];
      usage?: { total_tokens?: number };
    };
    const choice = body.choices?.[0];
    const truncated = choice?.finish_reason === "length";
    log(truncated ? "incomplete" : "ok", body.usage?.total_tokens);
    if (truncated) return { ok: false, error: "Jawaban AI kepotong. Coba pertanyaan yang lebih spesifik." };
    const text = choice?.message?.content ?? "";
    return text ? { ok: true, text } : { ok: false, error: "AI tidak mengirim jawaban. Coba lagi ya." };
  } catch (error) {
    log(error instanceof Error ? error.name : "unknown");
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return { ok: false, error: timedOut ? "AI kelamaan mikir (timeout). Coba lagi ya." : "Tidak bisa menghubungi AI. Coba lagi ya." };
  }
}
