import {
  analyzeRepositoryStream,
  fetchGitHubMetadataAndSha,
  parseGitHubRepoInput,
  type AnalysisStreamEvent,
  type AnalyzedRepositoryResult,
} from "@basewalk/core";
import { getCachedWalkthrough, saveCachedWalkthrough } from "@basewalk/db";
import { NextResponse } from "next/server";
import {
  AnalyzeRequestSchema,
  buildKeyScope,
  extractByokApiKey,
  getClientIp,
  mapAnalyzeError,
  subscribeSingleFlightStream,
} from "@/lib/analyze-route-utils";
import { checkRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;
export const runtime = "nodejs";

export async function POST(request: Request) {
  const deadlineAt = Date.now() + 52_000;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsedBody = AnalyzeRequestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? "Invalid request body." },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const limitResult = await checkRateLimit(`analyze:${ip}`, 10, 10 * 60_000);
  if (!limitResult.allowed) {
    return NextResponse.json(
      {
        error: "Too many analysis requests. Please try again shortly.",
        code: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limitResult.retryAfterSeconds) },
      }
    );
  }

  let apiKey: string | undefined;
  try {
    apiKey = extractByokApiKey(request);
  } catch (err) {
    const mapped = mapAnalyzeError(err, "api/analyze/stream");
    return NextResponse.json(
      { error: mapped.message, ...(mapped.code ? { code: mapped.code } : {}) },
      { status: mapped.statusCode }
    );
  }

  const { repoUrl, language, audienceMode, forceRefresh } = parsedBody.data;

  if (forceRefresh && !apiKey) {
    const refreshLimit = await checkRateLimit(
      `analyze-refresh:${ip}`,
      3,
      60 * 60_000
    );
    if (!refreshLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many refresh requests. Please try again later.",
          code: "RATE_LIMITED",
        },
        {
          status: 429,
          headers: { "Retry-After": String(refreshLimit.retryAfterSeconds) },
        }
      );
    }
  }

  const encoder = new TextEncoder();
  let clientClosed = false;
  let detachSubscriber: (() => void) | null = null;

  const onRequestAbort = () => {
    clientClosed = true;
    detachSubscriber?.();
  };

  if (request.signal.aborted) {
    clientClosed = true;
  } else {
    request.signal.addEventListener("abort", onRequestAbort, { once: true });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: AnalysisStreamEvent) => {
        if (clientClosed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          clientClosed = true;
        }
      };

      try {
        const parsedRepo = parseGitHubRepoInput(repoUrl);

        send({
          type: "stage",
          stage: "checking_cache",
          message:
            language === "ar"
              ? "جاري فحص حالة المشروع والـ Cache..."
              : "Checking repository metadata and cache...",
        });

        const metadata = await fetchGitHubMetadataAndSha(parsedRepo, {
          signal: AbortSignal.any([
            request.signal,
            AbortSignal.timeout(Math.max(4_000, deadlineAt - Date.now())),
          ]),
        });

        if (!forceRefresh) {
          const cached = await getCachedWalkthrough({
            owner: parsedRepo.owner,
            repo: parsedRepo.repo,
            commitSha: metadata.latestCommitSha,
            language,
            audienceMode,
          });

          if (cached) {
            send({
              type: "complete",
              cached: true,
              result: cached as AnalyzedRepositoryResult,
            });
            return;
          }
        }

        const keyScope = buildKeyScope(apiKey);
        const streamKey = `${parsedRepo.fullName.toLowerCase()}:${metadata.latestCommitSha}:${language}:${audienceMode}:${keyScope}`;
        const remainingMs = Math.max(8_000, deadlineAt - Date.now());

        const subscription = subscribeSingleFlightStream(
          streamKey,
          send,
          async (sharedSignal, broadcast) => {
            try {
              await analyzeRepositoryStream(
                {
                  repoUrl: parsedRepo.fullName,
                  language,
                  audienceMode,
                  apiKey,
                  signal: sharedSignal,
                  prefetchedMetadata: metadata,
                  onBeforeComplete: async (result) => {
                    await saveCachedWalkthrough(result, audienceMode);
                  },
                },
                broadcast
              );
            } catch (err) {
              const mapped = mapAnalyzeError(err, "api/analyze/stream");
              broadcast({
                type: "error",
                message: mapped.message,
                code: mapped.code,
                statusCode: mapped.statusCode,
              });
            }
          },
          remainingMs
        );

        detachSubscriber = subscription.unsubscribe;
        await subscription.done;
      } catch (err) {
        const mapped = mapAnalyzeError(err, "api/analyze/stream");
        send({
          type: "error",
          message: mapped.message,
          code: mapped.code,
          statusCode: mapped.statusCode,
        });
      } finally {
        detachSubscriber?.();
        request.signal.removeEventListener("abort", onRequestAbort);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
    cancel() {
      clientClosed = true;
      detachSubscriber?.();
      request.signal.removeEventListener("abort", onRequestAbort);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
