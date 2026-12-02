import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { askGemini } = await import("./gemini");

// Mocked provider: checks our request and response handling, not live AI output.
const respond = (status: number, body: unknown) => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("askGemini", () => {
  it("does not call out without a key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchMock = respond(200, {});
    expect((await askGemini("x")).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends one capped, unstored request and reads the model output", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchMock = respond(200, { status: "completed", steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: "{}" }] }] });
    expect(await askGemini("x")).toEqual({ ok: true, text: "{}" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).not.toContain("test-key");
    expect(init.headers["x-goog-api-key"]).toBe("test-key");
    expect(JSON.parse(init.body)).toMatchObject({ store: false, generation_config: { max_output_tokens: 1200 } });
  });

  it("fails gracefully on quota, truncation and network errors", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    respond(429, {});
    expect(await askGemini("x")).toMatchObject({ ok: false, error: expect.stringContaining("Kuota") });
    respond(200, { status: "incomplete" });
    expect(await askGemini("x")).toMatchObject({ ok: false, error: expect.stringContaining("kepotong") });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    expect((await askGemini("x")).ok).toBe(false);
  });
});
