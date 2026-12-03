import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withAiCredit, type Rpc } from "@/features/credits/credits";

vi.mock("server-only", () => ({}));
const { askAI, isAiConfigured, providerOrder } = await import("./router");
const { strictSchema } = await import("./openai-compatible");

// Mocked providers: checks routing, fallback and accounting, not live AI output.
const gemini = () => new Response(JSON.stringify({ status: "completed", steps: [{ type: "model_output", content: [{ type: "text", text: '{"from":"gemini"}' }] }] }));
const groq = () => new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{"from":"groq"}' } }] }));
const status = (code: number) => () => new Response("{}", { status: code });

function mock(replies: { gemini?: () => Response; groq?: () => Response; openrouter?: () => Response }) {
  const fn = vi.fn(async (url: string, _init: RequestInit) => {
    const name = url.includes("googleapis") ? "gemini" : url.includes("groq.com") ? "groq" : "openrouter";
    return (replies[name] ?? status(500))();
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
const ask = (extra: object = {}) => askAI({ input: "halo", system: "s", schema: { type: "object", properties: { from: { type: "string" } } }, prefer: "groq", ...extra });
const image = [{ type: "text", text: "baca" }, { type: "image", data: "AA==", mime_type: "image/png" }];

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "g-key");
  vi.stubEnv("GROQ_API_KEY", "q-key");
  vi.stubEnv("OPENROUTER_API_KEY", "");
  vi.stubEnv("OPENROUTER_MODEL", "");
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AI provider router", () => {
  it("sends text to Groq first with the key only in the header", async () => {
    const fetchMock = mock({ groq });
    expect(await ask()).toEqual({ ok: true, text: '{"from":"groq"}' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).not.toContain("q-key");
    expect(String(init.body)).not.toContain("q-key");
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "openai/gpt-oss-120b", include_reasoning: false });
  });

  it("falls back on rate limits, invalid keys and unreadable answers", async () => {
    for (const code of [429, 401, 503]) {
      const fetchMock = mock({ groq: status(code), gemini });
      expect(await ask()).toEqual({ ok: true, text: '{"from":"gemini"}' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    }
    mock({ groq, gemini });
    expect(await ask({ accept: (t: string) => t.includes("gemini") })).toEqual({ ok: true, text: '{"from":"gemini"}' });
  });

  it("never sends images to a text-only provider", async () => {
    const fetchMock = mock({ gemini: status(503), groq });
    expect((await ask({ input: image })).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toContain("googleapis");
    mock({ gemini });
    expect((await ask({ input: image })).ok).toBe(true);
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(providerOrder("gemini", true)).toEqual([]);
    expect(isAiConfigured(true)).toBe(false);
    expect(isAiConfigured()).toBe(true);
  });

  it("stops after one try each and reports in Indonesian", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "o-key");
    vi.stubEnv("OPENROUTER_MODEL", "some/model");
    const fetchMock = mock({});
    expect(await ask()).toMatchObject({ ok: false, error: expect.stringContaining("Semua layanan AI") });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("charges one credit despite fallback and none when everything fails", async () => {
    const calls: string[] = [];
    const client: Rpc = {
      rpc: async (fn) => {
        calls.push(fn);
        return { data: { status: "ok", id: "r1" }, error: null };
      },
    };
    const run = () => ask().then((r) => (r.ok ? { ok: true as const, data: r.text } : { ok: false as const, error: r.error }));
    mock({ groq: status(500), gemini });
    await withAiCredit(client, "w", "k", run);
    expect(calls).toEqual(["reserve_ai_credit", "confirm_ai_credit"]);
    calls.length = 0;
    mock({});
    await withAiCredit(client, "w", "k2", run);
    expect(calls).toEqual(["reserve_ai_credit", "release_ai_credit"]);
  });

  it("closes every object for strict structured output", () => {
    expect(strictSchema({ type: "object", properties: { a: { type: "array", items: { type: "object", properties: { b: { type: "string" } } } } } })).toMatchObject({
      additionalProperties: false,
      required: ["a"],
      properties: { a: { items: { additionalProperties: false, required: ["b"] } } },
    });
  });
});
