export type ProviderResult = { ok: true; text: string } | { ok: false; error: string; quota?: boolean };

/** Usage log without prompts, answers or keys. */
export function logUsage(provider: string, model: string, status: string, startedAt: number, tokens?: number) {
  console.info(`[ai] provider=${provider} model=${model} status=${status} ms=${Date.now() - startedAt}${tokens ? ` tokens=${tokens}` : ""}`);
}
