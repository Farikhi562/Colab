import "server-only";
import { logUsage, type ProviderResult } from "./types";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
/** Default 1,200; configurable within safe bounds. */
const maxOutputTokens = () => {
  const value = Number(process.env.AI_MAX_OUTPUT_TOKENS);
  return Number.isInteger(value) && value >= 256 ? Math.min(value, 4000) : 1200;
};
const TIMEOUT_MS = 30_000;


/** One request, no tools, no retries (the router decides about fallbacks). */
export async function askGemini(
  /** Text, or content parts (text, image, document) for multimodal requests. */
  input: string | object[],
  { system = "", schema = { type: "object" }, maxTokens, timeoutMs = TIMEOUT_MS }: { system?: string; schema?: object; maxTokens?: number; timeoutMs?: number } = {},
): Promise<ProviderResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, error: "AI belum diaktifkan di server." };
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const started = Date.now();
  const log = (status: string, tokens?: number) => logUsage("gemini", model, status, started, tokens);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model,
        system_instruction: system,
        input,
        // Do not keep team data in Google's interaction history.
        store: false,
        response_format: { type: "text", mime_type: "application/json", schema },
        // Thinking tokens count against the output cap, so keep them minimal.
        generation_config: { max_output_tokens: maxTokens ?? maxOutputTokens(), thinking_level: model.includes("flash-lite") ? "minimal" : "low" },
      }),
    });
    if (!res.ok) {
      // Log status only: provider error bodies can echo request content.
      log(`http_${res.status}`);
      if (res.status === 429) return { ok: false, quota: true, error: "Kuota AI lagi habis. Coba lagi sebentar ya." };
      if (res.status === 401 || res.status === 403) return { ok: false, error: "API key Gemini ditolak. Cek konfigurasi server." };
      if (res.status === 400 || res.status === 404) return { ok: false, error: "Permintaan AI ditolak. Cek GEMINI_API_KEY dan GEMINI_MODEL di server." };
      return { ok: false, error: "AI lagi bermasalah. Coba lagi sebentar ya." };
    }
    const body = (await res.json()) as { usage?: { total_tokens?: number }; status?: string; steps?: { type?: string; content?: { type?: string; text?: string }[] }[] };
    log(body.status === "incomplete" ? "incomplete" : "ok", body.usage?.total_tokens);
    if (body.status === "incomplete") return { ok: false, error: "Jawaban AI kepotong. Coba pertanyaan yang lebih spesifik." };
    const text = (body.steps ?? [])
      .filter((s) => s.type === "model_output")
      .flatMap((s) => s.content ?? [])
      .filter((c) => c.type === "text")
      .map((c) => c.text ?? "")
      .join("");
    if (!text) return { ok: false, error: "AI tidak mengirim jawaban. Coba lagi ya." };
    return { ok: true, text };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    log(error instanceof Error ? error.name : "unknown");
    return { ok: false, error: timedOut ? "AI kelamaan mikir (timeout). Coba lagi ya." : "Tidak bisa menghubungi AI. Coba lagi ya." };
  }
}
