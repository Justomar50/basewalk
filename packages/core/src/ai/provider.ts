import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModelV1 } from "ai";
import { BasewalkError } from "../errors";

export type AIProviderName =
  | "gemini"
  | "groq"
  | "nvidia"
  | "sambanova"
  | "cohere"
  | "openrouter"
  | "custom";

export interface ProviderCandidate {
  id: string;
  provider: AIProviderName;
  modelId: string;
  displayModel: string;
  createModel: () => LanguageModelV1;
}

export interface ResolveProviderOptions {
  apiKey?: string;
  model?: string;
  env?: Record<string, string | undefined>;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
const DEFAULT_GEMINI_FALLBACK_MODELS = ["gemini-3.5-flash-lite"];
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
const DEFAULT_NVIDIA_MODEL = "qwen/qwen4-35b-a3b";
const DEFAULT_SAMBANOVA_MODEL = "gemma-4-31B-it";
const DEFAULT_COHERE_MODEL = "command-a-03-2025";
const DEFAULT_OPENROUTER_MODEL = "openrouter/free";

const QUOTA_COOLDOWN_MS = 60_000;
const UNAVAILABLE_COOLDOWN_MS = 30_000;
const TRANSIENT_COOLDOWN_MS = 15_000;

const providerCooldowns = new Map<string, number>();

export function resetProviderCooldowns(): void {
  providerCooldowns.clear();
}

function parseGeminiKeys(env: Record<string, string | undefined>): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();

  const addKey = (raw: string | undefined) => {
    const trimmed = raw?.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    keys.push(trimmed);
  };

  if (env.GEMINI_API_KEYS) {
    for (const part of env.GEMINI_API_KEYS.split(",")) {
      addKey(part);
    }
  }
  addKey(env.GEMINI_API_KEY);

  return keys;
}

function parseGeminiFallbackModels(
  env: Record<string, string | undefined>,
  primaryModel: string
): string[] {
  const raw = env.GEMINI_FALLBACK_MODELS;
  const list =
    raw === undefined
      ? DEFAULT_GEMINI_FALLBACK_MODELS
      : raw
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean);

  const seen = new Set<string>([primaryModel]);
  const deduped: string[] = [];
  for (const m of list) {
    if (!seen.has(m)) {
      seen.add(m);
      deduped.push(m);
    }
  }
  return deduped;
}

/**
 * Builds an ordered list of AI provider candidates.
 * - If a caller supplies a distinct BYOK `apiKey` (not matching a server key),
 *   returns ONLY Gemini candidates using that key (primary + Gemini fallback models),
 *   never touching server-managed keys.
 * - Otherwise builds a zero-budget free-tier failover chain:
 *   Gemini primary -> Gemini fallback model(s) -> Groq Free -> OpenRouter Free -> optional Custom endpoint.
 */
export function resolveProviderCandidates(
  options?: ResolveProviderOptions
): ProviderCandidate[] {
  const env = options?.env ?? process.env;
  const geminiModel =
    options?.model?.trim() || env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const geminiFallbacks = parseGeminiFallbackModels(env, geminiModel);
  const serverGeminiKeys = parseGeminiKeys(env);

  const byokKey = options?.apiKey?.trim();
  const isDistinctByok =
    Boolean(byokKey) && !serverGeminiKeys.includes(byokKey ?? "");

  if (isDistinctByok && byokKey) {
    const byokCandidates: ProviderCandidate[] = [
      {
        id: "byok:gemini:primary",
        provider: "gemini",
        modelId: geminiModel,
        displayModel: geminiModel,
        createModel: () =>
          createGoogleGenerativeAI({ apiKey: byokKey })(geminiModel),
      },
    ];
    for (const fbModel of geminiFallbacks) {
      byokCandidates.push({
        id: `byok:gemini:${fbModel}`,
        provider: "gemini",
        modelId: fbModel,
        displayModel: fbModel,
        createModel: () =>
          createGoogleGenerativeAI({ apiKey: byokKey })(fbModel),
      });
    }
    return byokCandidates;
  }

  const candidates: ProviderCandidate[] = [];

  // 1a. Google Gemini Free Tier — Primary model across configured keys
  serverGeminiKeys.forEach((apiKey, idx) => {
    candidates.push({
      id: `gemini:${idx}`,
      provider: "gemini",
      modelId: geminiModel,
      displayModel: geminiModel,
      createModel: () => createGoogleGenerativeAI({ apiKey })(geminiModel),
    });
  });

  // 1b. Google Gemini Free Tier — Fast fallback model(s) (e.g. gemini-3.1-flash-lite)
  for (const fbModel of geminiFallbacks) {
    serverGeminiKeys.forEach((apiKey, idx) => {
      candidates.push({
        id: `gemini-fb:${idx}:${fbModel}`,
        provider: "gemini",
        modelId: fbModel,
        displayModel: fbModel,
        createModel: () => createGoogleGenerativeAI({ apiKey })(fbModel),
      });
    });
  }

  // 2. Groq Free Tier (OpenAI-compatible, no card)
  const groqKey = env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const groqModel = env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
    candidates.push({
      id: "groq:0",
      provider: "groq",
      modelId: groqModel,
      displayModel: `groq/${groqModel}`,
      createModel: () =>
        createOpenAICompatible({
          name: "groq",
          baseURL: "https://api.groq.com/openai/v1",
          apiKey: groqKey,
        })(groqModel),
    });
  }

  // 3. NVIDIA NIM Free Tier (OpenAI-compatible, no card — build.nvidia.com)
  const nvidiaKey = env.NVIDIA_API_KEY?.trim();
  if (nvidiaKey) {
    const nvidiaModel = env.NVIDIA_MODEL?.trim() || DEFAULT_NVIDIA_MODEL;
    candidates.push({
      id: "nvidia:0",
      provider: "nvidia",
      modelId: nvidiaModel,
      displayModel: `nvidia/${nvidiaModel}`,
      createModel: () =>
        createOpenAICompatible({
          name: "nvidia",
          baseURL: "https://integrate.api.nvidia.com/v1",
          apiKey: nvidiaKey,
        })(nvidiaModel),
    });
  }

  // 4. SambaNova Cloud Free Tier (OpenAI-compatible, no card — cloud.sambanova.ai)
  const sambanovaKey = env.SAMBANOVA_API_KEY?.trim();
  if (sambanovaKey) {
    const sambanovaModel =
      env.SAMBANOVA_MODEL?.trim() || DEFAULT_SAMBANOVA_MODEL;
    candidates.push({
      id: "sambanova:0",
      provider: "sambanova",
      modelId: sambanovaModel,
      displayModel: `sambanova/${sambanovaModel}`,
      createModel: () =>
        createOpenAICompatible({
          name: "sambanova",
          baseURL: "https://api.sambanova.ai/v1",
          apiKey: sambanovaKey,
        })(sambanovaModel),
    });
  }

  // 5. Cohere Free Trial Tier (OpenAI-compatible, no card — dashboard.cohere.com)
  const cohereKey = env.COHERE_API_KEY?.trim();
  if (cohereKey) {
    const cohereModel = env.COHERE_MODEL?.trim() || DEFAULT_COHERE_MODEL;
    candidates.push({
      id: "cohere:0",
      provider: "cohere",
      modelId: cohereModel,
      displayModel: `cohere/${cohereModel}`,
      createModel: () =>
        createOpenAICompatible({
          name: "cohere",
          baseURL: "https://api.cohere.ai/compatibility/v1",
          apiKey: cohereKey,
        })(cohereModel),
    });
  }

  // 6. OpenRouter Free Models (OpenAI-compatible, no card)
  const openrouterKey = env.OPENROUTER_API_KEY?.trim();
  if (openrouterKey) {
    const openrouterModel =
      env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
    const appUrl =
      env.NEXT_PUBLIC_APP_URL?.trim()?.replace(/\/+$/, "") ||
      "https://basewalk.dev";
    candidates.push({
      id: "openrouter:0",
      provider: "openrouter",
      modelId: openrouterModel,
      displayModel: `openrouter/${openrouterModel}`,
      createModel: () =>
        createOpenAICompatible({
          name: "openrouter",
          baseURL: "https://openrouter.ai/api/v1",
          apiKey: openrouterKey,
          headers: {
            "HTTP-Referer": appUrl,
            "X-Title": "Basewalk",
          },
        })(openrouterModel),
    });
  }

  // 4. Optional Custom OpenAI-Compatible Free Provider (e.g. Cerebras, Mistral, GitHub Models)
  const customUrl = env.CUSTOM_AI_BASE_URL?.trim();
  const customKey = env.CUSTOM_AI_API_KEY?.trim();
  const customModel = env.CUSTOM_AI_MODEL?.trim();
  if (customUrl && customKey && customModel) {
    candidates.push({
      id: "custom:0",
      provider: "custom",
      modelId: customModel,
      displayModel: `custom/${customModel}`,
      createModel: () =>
        createOpenAICompatible({
          name: "custom",
          baseURL: customUrl,
          apiKey: customKey,
        })(customModel),
    });
  }

  if (candidates.length === 0) {
    throw new BasewalkError(
      "Missing AI provider API key. Configure GEMINI_API_KEY (or GROQ_API_KEY / OPENROUTER_API_KEY) in .env, or provide your own Gemini API key.",
      400,
      "MISSING_API_KEY"
    );
  }

  return candidates;
}

function collectErrorChain(err: unknown): unknown[] {
  const chain: unknown[] = [];
  const visited = new Set<unknown>();
  const queue: unknown[] = [err];

  while (queue.length > 0 && chain.length < 8) {
    const current = queue.shift();
    if (!current || visited.has(current)) continue;
    visited.add(current);
    chain.push(current);

    if (typeof current === "object") {
      const rec = current as {
        cause?: unknown;
        lastError?: unknown;
        errors?: unknown[];
      };
      if (rec.lastError) queue.push(rec.lastError);
      if (rec.cause) queue.push(rec.cause);
      if (Array.isArray(rec.errors) && rec.errors.length > 0) {
        queue.push(rec.errors[rec.errors.length - 1]);
      }
    }
  }

  return chain;
}

function extractStatusCode(err: unknown): number | undefined {
  for (const item of collectErrorChain(err)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { statusCode?: unknown; status?: unknown };
    if (typeof rec.statusCode === "number") return rec.statusCode;
    if (typeof rec.status === "number") return rec.status;
  }
  return undefined;
}

function hasRetryableFlag(err: unknown): boolean {
  for (const item of collectErrorChain(err)) {
    if (
      item &&
      typeof item === "object" &&
      (item as { isRetryable?: unknown }).isRetryable === true
    ) {
      return true;
    }
  }
  return false;
}

function extractCombinedErrorText(err: unknown): string {
  const parts: string[] = [];
  for (const item of collectErrorChain(err)) {
    if (item instanceof Error) {
      if (item.name) parts.push(item.name);
      if (item.message) parts.push(item.message);
    } else if (item && typeof item === "object") {
      const rec = item as {
        name?: unknown;
        message?: unknown;
        responseBody?: unknown;
      };
      if (typeof rec.name === "string") parts.push(rec.name);
      if (typeof rec.message === "string") parts.push(rec.message);
      if (typeof rec.responseBody === "string") {
        parts.push(rec.responseBody.slice(0, 300));
      }
    } else if (typeof item === "string") {
      parts.push(item);
    }
  }
  return parts.join(" ");
}

/**
 * Determines whether an upstream AI error should trigger automatic failover
 * to the next configured provider in the chain.
 */
export function isFailoverEligibleError(err: unknown): boolean {
  if (err instanceof BasewalkError) return false;
  if (err instanceof Error && err.name === "AbortError") return false;

  if (
    err instanceof Error &&
    (err.name === "AI_NoObjectGeneratedError" ||
      err.name === "NoObjectGeneratedError" ||
      err.name === "AI_RetryError")
  ) {
    return true;
  }

  if (hasRetryableFlag(err)) {
    return true;
  }

  const status = extractStatusCode(err);
  if (
    status === 401 ||
    status === 402 ||
    status === 403 ||
    status === 404 ||
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }

  const msg = extractCombinedErrorText(err);
  return /402|payment required|insufficient credits|429|quota|resource_exhausted|rate[\s_-]?limit|too many requests|overloaded|high demand|unavailable|service unavailable|503|502|500|504|econnreset|etimedout|timeout|fetch failed|invalid api key|api_key_invalid|model.*not found|deprecated|no object generated|did not match schema/i.test(
    msg
  );
}

function computeCooldownMs(err: unknown): number {
  const status = extractStatusCode(err);
  const msg = extractCombinedErrorText(err);
  if (
    status === 429 ||
    status === 401 ||
    status === 402 ||
    status === 403 ||
    /402|payment required|insufficient credits|429|quota|resource_exhausted|rate[\s_-]?limit|invalid api key/i.test(
      msg
    )
  ) {
    return QUOTA_COOLDOWN_MS;
  }
  if (
    status === 503 ||
    /503|unavailable|high demand|overloaded/i.test(msg)
  ) {
    return UNAVAILABLE_COOLDOWN_MS;
  }
  return TRANSIENT_COOLDOWN_MS;
}

/**
 * Orders candidates so healthy (non-cooled-down) providers run first in priority order.
 * If all providers are currently in cooldown, returns them sorted by earliest expiry.
 */
export function orderCandidatesByCooldown(
  candidates: ProviderCandidate[],
  now: number = Date.now()
): ProviderCandidate[] {
  const healthy: ProviderCandidate[] = [];
  const cooling: Array<{ candidate: ProviderCandidate; expiresAt: number }> = [];

  for (const candidate of candidates) {
    const expiresAt = providerCooldowns.get(candidate.id);
    if (expiresAt !== undefined && expiresAt > now) {
      cooling.push({ candidate, expiresAt });
    } else {
      if (expiresAt !== undefined) {
        providerCooldowns.delete(candidate.id);
      }
      healthy.push(candidate);
    }
  }

  cooling.sort((a, b) => a.expiresAt - b.expiresAt);
  return [...healthy, ...cooling.map((c) => c.candidate)];
}

function combineAttemptSignal(
  outerSignal?: AbortSignal,
  attemptTimeoutMs?: number
): AbortSignal | undefined {
  if (!attemptTimeoutMs) return outerSignal;
  const timeoutSignal = AbortSignal.timeout(attemptTimeoutMs);
  if (!outerSignal) return timeoutSignal;
  return AbortSignal.any([outerSignal, timeoutSignal]);
}

function isModelWideFailure(err: unknown): boolean {
  const status = extractStatusCode(err);
  if (status === 404 || status === 503) return true;
  if (
    err instanceof Error &&
    (err.name === "AI_NoObjectGeneratedError" ||
      err.name === "NoObjectGeneratedError")
  ) {
    return true;
  }
  const msg = extractCombinedErrorText(err);
  return /503|unavailable|high demand|overloaded|model.*not found|deprecated|no object generated|did not match schema/i.test(
    msg
  );
}

/**
 * Executes a non-streaming (or full-object-replacement) AI operation with automatic failover across candidates.
 */
export async function executeWithProviderFailover<T>(
  candidates: ProviderCandidate[],
  runner: (
    candidate: ProviderCandidate,
    attemptSignal?: AbortSignal
  ) => Promise<T>,
  options?: {
    signal?: AbortSignal;
    attemptTimeoutMs?: number;
    now?: () => number;
  }
): Promise<{ value: T; candidate: ProviderCandidate }> {
  const nowFn = options?.now ?? Date.now;
  const ordered = orderCandidatesByCooldown(candidates, nowFn());
  const failedModelIds = new Set<string>();
  let lastError: unknown;

  for (let i = 0; i < ordered.length; i++) {
    const candidate = ordered[i]!;
    if (options?.signal?.aborted) {
      throw new DOMException("The operation was aborted.", "AbortError");
    }

    // If an earlier key on this exact model already failed with a model-wide error (503/schema/404),
    // skip duplicate keys of the same failing model rather than wasting another doomed call.
    if (
      failedModelIds.has(candidate.modelId) &&
      lastError !== undefined
    ) {
      continue;
    }

    const attemptSignal = combineAttemptSignal(
      options?.signal,
      options?.attemptTimeoutMs
    );

    try {
      const value = await runner(candidate, attemptSignal);
      providerCooldowns.delete(candidate.id);
      return { value, candidate };
    } catch (err) {
      lastError = err;
      const hasNext = i < ordered.length - 1;
      if (
        !hasNext ||
        options?.signal?.aborted ||
        !isFailoverEligibleError(err)
      ) {
        throw err;
      }

      if (isModelWideFailure(err)) {
        failedModelIds.add(candidate.modelId);
      }

      const cooldownMs = computeCooldownMs(err);
      providerCooldowns.set(candidate.id, nowFn() + cooldownMs);
      console.warn(
        `[ai/provider] "${candidate.displayModel}" failed (${err instanceof Error ? err.message.slice(0, 120) : "error"}); failing over to next candidate (cooldown ${Math.round(cooldownMs / 1000)}s).`
      );
    }
  }

  throw lastError;
}

/**
 * Executes a streaming AI operation with automatic failover across candidates
 * if a provider fails BEFORE emitting any chunks/partials to the caller.
 */
export async function streamWithProviderFailover<T>(
  candidates: ProviderCandidate[],
  runner: (
    candidate: ProviderCandidate,
    markEmitted: () => void,
    attemptSignal?: AbortSignal
  ) => Promise<T>,
  options?: {
    signal?: AbortSignal;
    attemptTimeoutMs?: number;
    now?: () => number;
  }
): Promise<{ value: T; candidate: ProviderCandidate }> {
  const nowFn = options?.now ?? Date.now;
  const ordered = orderCandidatesByCooldown(candidates, nowFn());
  let lastError: unknown;

  for (let i = 0; i < ordered.length; i++) {
    const candidate = ordered[i]!;
    if (options?.signal?.aborted) {
      throw new DOMException("The operation was aborted.", "AbortError");
    }

    let emitted = false;
    const markEmitted = () => {
      emitted = true;
    };

    const attemptSignal = combineAttemptSignal(
      options?.signal,
      options?.attemptTimeoutMs
    );

    try {
      const value = await runner(candidate, markEmitted, attemptSignal);
      providerCooldowns.delete(candidate.id);
      return { value, candidate };
    } catch (err) {
      lastError = err;
      const hasNext = i < ordered.length - 1;
      if (
        emitted ||
        !hasNext ||
        options?.signal?.aborted ||
        !isFailoverEligibleError(err)
      ) {
        throw err;
      }

      const cooldownMs = computeCooldownMs(err);
      providerCooldowns.set(candidate.id, nowFn() + cooldownMs);
      console.warn(
        `[ai/provider] Stream "${candidate.displayModel}" failed before first chunk (${err instanceof Error ? err.message.slice(0, 120) : "error"}); failing over to "${ordered[i + 1]?.displayModel}".`
      );
    }
  }

  throw lastError;
}
