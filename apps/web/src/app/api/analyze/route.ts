import { NextResponse } from "next/server";
import {
  analyzeRepository,
  fetchGitHubMetadataAndSha,
  parseGitHubRepoInput,
} from "@basewalk/core";
import { getCachedWalkthrough, saveCachedWalkthrough } from "@basewalk/db";
import {
  AnalyzeRequestSchema,
  buildKeyScope,
  extractByokApiKey,
  getClientIp,
  mapAnalyzeError,
  withSingleFlight,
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

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request body." },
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
    const mapped = mapAnalyzeError(err, "api/analyze");
    return NextResponse.json(
      { error: mapped.message, ...(mapped.code ? { code: mapped.code } : {}) },
      { status: mapped.statusCode }
    );
  }

  if (parsed.data.forceRefresh && !apiKey) {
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

  try {
    const parsedRepo = parseGitHubRepoInput(parsed.data.repoUrl);
    const metadata = await fetchGitHubMetadataAndSha(parsedRepo, {
      signal: request.signal,
    });

    if (!parsed.data.forceRefresh) {
      const cached = await getCachedWalkthrough({
        owner: parsedRepo.owner,
        repo: parsedRepo.repo,
        commitSha: metadata.latestCommitSha,
        language: parsed.data.language,
        audienceMode: parsed.data.audienceMode,
      });
      if (cached) {
        return NextResponse.json(cached, {
          status: 200,
          headers: { "X-Basewalk-Cache": "HIT" },
        });
      }
    }

    const keyScope = buildKeyScope(apiKey);
    const singleFlightKey = `${parsedRepo.fullName.toLowerCase()}:${metadata.latestCommitSha}:${parsed.data.language}:${parsed.data.audienceMode}:${keyScope}`;
    const remainingMs = Math.max(8_000, deadlineAt - Date.now());

    const result = await withSingleFlight(
      singleFlightKey,
      async (sharedSignal) => {
        const analyzed = await analyzeRepository({
          repoUrl: parsedRepo.fullName,
          language: parsed.data.language,
          audienceMode: parsed.data.audienceMode,
          apiKey,
          signal: sharedSignal,
          prefetchedMetadata: metadata,
        });
        await saveCachedWalkthrough(analyzed, parsed.data.audienceMode);
        return analyzed;
      },
      remainingMs
    );

    return NextResponse.json(result, {
      status: 200,
      headers: { "X-Basewalk-Cache": "MISS" },
    });
  } catch (err) {
    const mapped = mapAnalyzeError(err, "api/analyze");
    return NextResponse.json(
      {
        error: mapped.message,
        ...(mapped.code ? { code: mapped.code } : {}),
      },
      { status: mapped.statusCode }
    );
  }
}
