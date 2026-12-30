import { createHash } from "node:crypto";
import { BasewalkError, type AnalysisStreamEvent } from "@basewalk/core";
import { z } from "zod";

export const AnalyzeRequestSchema = z.object({
  repoUrl: z
    .string()
    .min(3, "Please enter a GitHub repository URL or owner/repo.")
    .max(300, "Repository URL is too long."),
  language: z.enum(["en", "ar"]).default("en"),
  audienceMode: z.enum(["beginner", "developer", "founder"]).default("beginner"),
  forceRefresh: z.boolean().optional().default(false),
});

export type AnalyzeRequestBody = z.infer<typeof AnalyzeRequestSchema>;

export interface MappedAnalyzeError {
  message: string;
  code?: string;
  statusCode: number;
}

const VALID_BYOK_KEY_REGEX = /^[\x21-\x7E]{10,256}$/;

/**
 * Extracts the trusted client IP from proxy headers.
 * Prefers x-vercel-forwarded-for (only when running on Vercel), then x-real-ip,
 * then the last non-empty entry of x-forwarded-for (appended by the trusted reverse proxy).
 */
export function getClientIp(request: Request): string {
  if (process.env.VERCEL === "1") {
    const vercelForwarded = request.headers
      .get("x-vercel-forwarded-for")
      ?.split(",")[0]
      ?.trim();
    if (vercelForwarded) return vercelForwarded;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const entries = forwarded
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    const lastEntry = entries[entries.length - 1];
    if (lastEntry) return lastEntry;
  }

  return "local";
}

/**
 * Reads an optional BYOK Gemini API key strictly from request headers.
 * Throws a 400 BasewalkError if non-ASCII or malformed.
 */
export function extractByokApiKey(request: Request): string | undefined {
  const raw = request.headers.get("x-gemini-api-key")?.trim();
  if (!raw) return undefined;
  if (!VALID_BYOK_KEY_REGEX.test(raw)) {
    throw new BasewalkError(
      "Invalid API key format in x-gemini-api-key header.",
      400,
      "INVALID_API_KEY"
    );
  }
  return raw;
}

export function buildKeyScope(apiKey?: string): string {
  if (!apiKey) return "server";
  return `byok:${createHash("sha256").update(apiKey).digest("hex").slice(0, 12)}`;
}

const inFlightRequests = new Map<string, Promise<unknown>>();

/**
 * Deduplicates concurrent in-flight promises for the same key so parallel
 * requests for the same repo/commit/language share a single upstream run.
 * Uses an independent timeout signal so one caller disconnecting never aborts
 * other callers awaiting the same shared work.
 */
export function withSingleFlight<T>(
  key: string,
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 50_000
): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const sharedSignal = AbortSignal.timeout(timeoutMs);
  const promise = fn(sharedSignal).finally(() => {
    if (inFlightRequests.get(key) === promise) {
      inFlightRequests.delete(key);
    }
  });

  inFlightRequests.set(key, promise);
  return promise;
}

interface StreamHubEntry {
  subscribers: Set<(event: AnalysisStreamEvent) => void>;
  lastStage?: AnalysisStreamEvent;
  lastPartial?: AnalysisStreamEvent;
  done: Promise<void>;
}

const inFlightStreams = new Map<string, StreamHubEntry>();

/**
 * Shared single-flight pub/sub broadcaster for NDJSON streaming analyses.
 * Coalesces concurrent requests (including React Strict Mode double-mounts)
 * onto a single upstream tarball + LLM run. Detaching one subscriber never
 * aborts the shared run for other listeners.
 */
export function subscribeSingleFlightStream(
  key: string,
  onEvent: (event: AnalysisStreamEvent) => void,
  startRun: (
    sharedSignal: AbortSignal,
    broadcast: (event: AnalysisStreamEvent) => void
  ) => Promise<void>,
  timeoutMs = 50_000
): { done: Promise<void>; unsubscribe: () => void } {
  let entry = inFlightStreams.get(key);

  if (!entry) {
    const subscribers = new Set<(event: AnalysisStreamEvent) => void>();
    const sharedSignal = AbortSignal.timeout(timeoutMs);

    const created: StreamHubEntry = {
      subscribers,
      done: Promise.resolve(),
    };

    const broadcast = (event: AnalysisStreamEvent) => {
      if (event.type === "stage") {
        created.lastStage = event;
      } else if (event.type === "partial") {
        created.lastPartial = event;
      } else if (event.type === "partial_reset") {
        created.lastPartial = undefined;
      }
      for (const sub of subscribers) {
        try {
          sub(event);
        } catch {
          // Ignore individual subscriber delivery errors
        }
      }
    };

    created.done = startRun(sharedSignal, broadcast).finally(() => {
      if (inFlightStreams.get(key) === created) {
        inFlightStreams.delete(key);
      }
    });

    inFlightStreams.set(key, created);
    entry = created;
  } else {
    // Replay latest stage & partial snapshot to late-joining subscriber
    if (entry.lastStage) {
      try {
        onEvent(entry.lastStage);
      } catch {
        // Ignore
      }
    }
    if (entry.lastPartial) {
      try {
        onEvent(entry.lastPartial);
      } catch {
        // Ignore
      }
    }
  }

  entry.subscribers.add(onEvent);
  const currentEntry = entry;

  return {
    done: currentEntry.done,
    unsubscribe: () => {
      currentEntry.subscribers.delete(onEvent);
    },
  };
}

function hasErrorName(err: unknown, name: string): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 6 && current; depth++) {
    if (current instanceof Error && current.name === name) return true;
    if (typeof current === "object" && current !== null) {
      const rec = current as { cause?: unknown; lastError?: unknown };
      current = rec.lastError ?? rec.cause;
    } else {
      break;
    }
  }
  return false;
}

/**
 * Maps known domain, abort, timeout, and AI provider errors into consistent HTTP/stream payloads.
 */
export function mapAnalyzeError(
  err: unknown,
  logContext = "api/analyze"
): MappedAnalyzeError {
  if (err instanceof BasewalkError) {
    return {
      message: err.message,
      code: err.code,
      statusCode: err.statusCode,
    };
  }

  if (hasErrorName(err, "TimeoutError")) {
    return {
      message: "Analysis timed out before completing. Please try again.",
      code: "ANALYSIS_ABORTED",
      statusCode: 504,
    };
  }

  if (hasErrorName(err, "AbortError")) {
    return {
      message: "Request timed out or was cancelled.",
      code: "ANALYSIS_ABORTED",
      statusCode: 408,
    };
  }

  console.error(`[${logContext}] Unexpected error:`, err);

  const lastErrorMsg =
    err &&
    typeof err === "object" &&
    "lastError" in err &&
    (err as { lastError?: unknown }).lastError instanceof Error
      ? (err as { lastError: Error }).lastError.message
      : "";
  const rawMessage = `${err instanceof Error ? err.message : ""} ${lastErrorMsg}`;

  if (
    /api key not valid|invalid api key|api_key_invalid|incorrect api key/i.test(
      rawMessage
    )
  ) {
    return {
      message: "Invalid AI provider API key. Check your key and try again.",
      code: "INVALID_API_KEY",
      statusCode: 401,
    };
  }

  if (/quota|resource_exhausted|429|rate[\s_-]?limit/i.test(rawMessage)) {
    return {
      message:
        "AI provider quota exceeded across configured providers. Please try again shortly.",
      code: "AI_QUOTA_EXCEEDED",
      statusCode: 429,
    };
  }

  if (/503|unavailable|high demand|overloaded/i.test(rawMessage)) {
    return {
      message:
        "AI providers are temporarily overloaded. Please retry in a few seconds.",
      code: "AI_PROVIDER_UNAVAILABLE",
      statusCode: 503,
    };
  }

  if (
    /models\/.*not found|model.*not found|not supported for generateContent|deprecated|model.*unavailable/i.test(
      rawMessage
    )
  ) {
    return {
      message:
        "Configured AI model is not found or deprecated. Update GEMINI_MODEL / GROQ_MODEL / OPENROUTER_MODEL in your environment configuration.",
      code: "MODEL_NOT_FOUND",
      statusCode: 404,
    };
  }

  return {
    message: "Failed to analyze repository. Please try again later.",
    statusCode: 500,
  };
}
