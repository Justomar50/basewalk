import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { BasewalkError } from "../errors";
import { isSensitiveOrIgnoredPath } from "../github/fetcher";
import {
  executeWithProviderFailover,
  orderCandidatesByCooldown,
  resetProviderCooldowns,
  resolveProviderCandidates,
  streamWithProviderFailover,
} from "../ai/provider";

describe("multi-provider free AI failover router", () => {
  beforeEach(() => {
    resetProviderCooldowns();
  });

  it("builds ordered failover chain across multi-key Gemini primary + fallback, Groq, NVIDIA, SambaNova, Cohere, OpenRouter, and Custom", () => {
    const candidates = resolveProviderCandidates({
      env: {
        GEMINI_API_KEYS: "gem-1, gem-2, gem-1",
        GEMINI_API_KEY: "gem-3",
        GEMINI_MODEL: "gemini-3.1-flash-lite",
        GROQ_API_KEY: "groq-key",
        NVIDIA_API_KEY: "nv-key",
        SAMBANOVA_API_KEY: "sn-key",
        COHERE_API_KEY: "co-key",
        OPENROUTER_API_KEY: "or-key",
        CUSTOM_AI_BASE_URL: "https://models.example.com/v1",
        CUSTOM_AI_API_KEY: "custom-key",
        CUSTOM_AI_MODEL: "free-coder-70b",
      },
    });

    assert.equal(candidates.length, 12);
    assert.deepEqual(
      candidates.map((c) => `${c.provider}:${c.id}`),
      [
        "gemini:gemini:0",
        "gemini:gemini:1",
        "gemini:gemini:2",
        "gemini:gemini-fb:0:gemini-3.5-flash-lite",
        "gemini:gemini-fb:1:gemini-3.5-flash-lite",
        "gemini:gemini-fb:2:gemini-3.5-flash-lite",
        "groq:groq:0",
        "nvidia:nvidia:0",
        "sambanova:sambanova:0",
        "cohere:cohere:0",
        "openrouter:openrouter:0",
        "custom:custom:0",
      ]
    );
    assert.equal(candidates[0]?.displayModel, "gemini-3.1-flash-lite");
    assert.equal(candidates[3]?.displayModel, "gemini-3.5-flash-lite");
    assert.equal(candidates[6]?.displayModel, "groq/llama-3.3-70b-versatile");
    assert.equal(
      candidates[7]?.displayModel,
      "nvidia/qwen/qwen4-35b-a3b"
    );
    assert.equal(
      candidates[8]?.displayModel,
      "sambanova/gemma-4-31B-it"
    );
    assert.equal(candidates[9]?.displayModel, "cohere/command-a-03-2025");
    assert.equal(
      candidates[10]?.displayModel,
      "openrouter/openrouter/free"
    );
    assert.equal(candidates[11]?.displayModel, "custom/free-coder-70b");
  });

  it("enforces strict BYOK isolation for distinct user keys while allowing Gemini fallback on same key", () => {
    const candidates = resolveProviderCandidates({
      apiKey: "user-byok-key",
      env: {
        GEMINI_API_KEY: "server-gem",
        GROQ_API_KEY: "server-groq",
        OPENROUTER_API_KEY: "server-or",
      },
    });

    assert.equal(candidates.length, 2);
    assert.equal(candidates[0]?.id, "byok:gemini:primary");
    assert.equal(candidates[1]?.id, "byok:gemini:gemini-3.5-flash-lite");
    assert.ok(candidates.every((c) => c.provider === "gemini"));
  });

  it("preserves full server failover chain if BYOK key matches configured server GEMINI_API_KEY", () => {
    const candidates = resolveProviderCandidates({
      apiKey: "server-gem",
      env: {
        GEMINI_API_KEY: "server-gem",
        OPENROUTER_API_KEY: "server-or",
      },
    });

    assert.ok(candidates.some((c) => c.provider === "openrouter"));
    assert.ok(candidates.some((c) => c.modelId === "gemini-3.5-flash-lite"));
  });

  it("throws MISSING_API_KEY when no provider is configured", () => {
    assert.throws(
      () => resolveProviderCandidates({ env: {} }),
      (err: unknown) =>
        err instanceof BasewalkError && err.code === "MISSING_API_KEY"
    );
  });

  it("automatically fails over on 429 quota errors and skips cooled-down provider on next call", async () => {
    const candidates = resolveProviderCandidates({
      env: {
        GEMINI_API_KEY: "gem-1",
        GEMINI_FALLBACK_MODELS: "",
        GROQ_API_KEY: "groq-1",
        OPENROUTER_API_KEY: "or-1",
      },
    });

    const attempted1: string[] = [];
    let currentTime = 1_000_000;

    const first = await executeWithProviderFailover(
      candidates,
      async (candidate) => {
        attempted1.push(candidate.id);
        if (candidate.provider === "gemini") {
          throw Object.assign(new Error("429 RESOURCE_EXHAUSTED"), {
            statusCode: 429,
          });
        }
        return "ok-from-groq";
      },
      { now: () => currentTime }
    );

    assert.deepEqual(attempted1, ["gemini:0", "groq:0"]);
    assert.equal(first.value, "ok-from-groq");
    assert.equal(first.candidate.provider, "groq");

    currentTime += 5_000;
    const ordered = orderCandidatesByCooldown(candidates, currentTime);
    assert.equal(ordered[0]?.id, "groq:0");
    assert.equal(ordered[ordered.length - 1]?.id, "gemini:0");

    currentTime += 61_000;
    const recovered = orderCandidatesByCooldown(candidates, currentTime);
    assert.equal(recovered[0]?.id, "gemini:0");
  });

  it("automatically fails over on AI_RetryError wrapping 503 UNAVAILABLE", async () => {
    const candidates = resolveProviderCandidates({
      env: {
        GEMINI_API_KEY: "gem-1",
        OPENROUTER_API_KEY: "or-1",
      },
    });

    const attempted: string[] = [];
    const res = await executeWithProviderFailover(candidates, async (c) => {
      attempted.push(c.displayModel);
      if (c.modelId === "gemini-3.1-flash-lite") {
        const inner = Object.assign(
          new Error("This model is currently experiencing high demand."),
          { statusCode: 503, isRetryable: true }
        );
        const retryErr = Object.assign(
          new Error("Failed after 3 attempts."),
          { name: "AI_RetryError", lastError: inner }
        );
        throw retryErr;
      }
      return "recovered-on-3.5-flash-lite";
    });

    assert.deepEqual(attempted, [
      "gemini-3.1-flash-lite",
      "gemini-3.5-flash-lite",
    ]);
    assert.equal(res.value, "recovered-on-3.5-flash-lite");
  });

  it("streams failover before first chunk, but does not retry after chunks are emitted", async () => {
    const candidates = resolveProviderCandidates({
      env: {
        GEMINI_API_KEY: "gem-1",
        GEMINI_FALLBACK_MODELS: "",
        GROQ_API_KEY: "groq-1",
      },
    });

    const preEmit = await streamWithProviderFailover(
      candidates,
      async (candidate, markEmitted) => {
        if (candidate.provider === "gemini") {
          throw new Error("429 Too Many Requests");
        }
        markEmitted();
        return "streamed-from-groq";
      }
    );
    assert.equal(preEmit.value, "streamed-from-groq");
    assert.equal(preEmit.candidate.provider, "groq");

    resetProviderCooldowns();

    let attempts = 0;
    await assert.rejects(
      () =>
        streamWithProviderFailover(candidates, async (_candidate, markEmitted) => {
          attempts++;
          markEmitted();
          throw new Error("503 Service Unavailable mid-stream");
        }),
      /503 Service Unavailable/
    );
    assert.equal(attempts, 1);
  });

  it("never fails over on AbortError", async () => {
    const candidates = resolveProviderCandidates({
      env: {
        GEMINI_API_KEY: "gem-1",
        GROQ_API_KEY: "groq-1",
      },
    });

    let attempts = 0;
    await assert.rejects(
      () =>
        executeWithProviderFailover(candidates, async () => {
          attempts++;
          const err = new Error("Aborted");
          err.name = "AbortError";
          throw err;
        }),
      /Aborted/
    );
    assert.equal(attempts, 1);
  });

  it("fails over automatically on AI_NoObjectGeneratedError schema truncation", async () => {
    const candidates = resolveProviderCandidates({
      env: {
        GEMINI_API_KEY: "gem-1",
        GEMINI_FALLBACK_MODELS: "",
        OPENROUTER_API_KEY: "or-1",
      },
    });

    const attempted: string[] = [];
    const res = await executeWithProviderFailover(candidates, async (c) => {
      attempted.push(c.provider);
      if (c.provider === "gemini") {
        const err = new Error("No object generated: response did not match schema.");
        err.name = "AI_NoObjectGeneratedError";
        throw err;
      }
      return "recovered-from-openrouter";
    });

    assert.deepEqual(attempted, ["gemini", "openrouter"]);
    assert.equal(res.value, "recovered-from-openrouter");
  });

  it("allows Next.js catch-all [...slug] paths while blocking traversal and secrets", () => {
    assert.equal(isSensitiveOrIgnoredPath("src/app/[...slug]/page.tsx"), false);
    assert.equal(isSensitiveOrIgnoredPath(".env.example"), false);
    assert.equal(isSensitiveOrIgnoredPath(".env"), true);
    assert.equal(isSensitiveOrIgnoredPath(".env.local"), true);
    assert.equal(isSensitiveOrIgnoredPath("certs/server.pem"), true);
    assert.equal(isSensitiveOrIgnoredPath("../etc/passwd"), true);
  });

  it("fails over automatically across NVIDIA -> SambaNova -> OpenRouter on 402/429", async () => {
    const candidates = resolveProviderCandidates({
      env: {
        NVIDIA_API_KEY: "nv-1",
        SAMBANOVA_API_KEY: "sn-1",
        OPENROUTER_API_KEY: "or-1",
      },
    });

    const attempted: string[] = [];
    const res = await executeWithProviderFailover(candidates, async (c) => {
      attempted.push(c.provider);
      if (c.provider === "nvidia") {
        throw Object.assign(new Error("402 Payment Required"), {
          statusCode: 402,
        });
      }
      if (c.provider === "sambanova") {
        throw Object.assign(new Error("429 Rate Limit"), { statusCode: 429 });
      }
      return "ok-from-openrouter";
    });

    assert.deepEqual(attempted, ["nvidia", "sambanova", "openrouter"]);
    assert.equal(res.value, "ok-from-openrouter");
  });
});
