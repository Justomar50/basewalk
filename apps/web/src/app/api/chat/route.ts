import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ChatMessageSchema,
  streamRepositoryChat,
  type ChatStreamEvent,
} from "@basewalk/core";
import {
  extractByokApiKey,
  getClientIp,
  mapAnalyzeError,
} from "@/lib/analyze-route-utils";
import { checkRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;
export const runtime = "nodejs";

const ChatRequestSchema = z.object({
  repoUrl: z
    .string()
    .min(3, "Please enter a GitHub repository URL or owner/repo.")
    .max(300, "Repository URL is too long."),
  commitSha: z
    .string()
    .regex(/^[0-9a-f]{7,40}$/i, "Invalid commit SHA format.")
    .optional(),
  language: z.enum(["en", "ar"]).default("en"),
  audienceMode: z.enum(["beginner", "developer", "founder"]).default("beginner"),
  messages: z.array(ChatMessageSchema).min(1).max(12),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request body." },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const limitResult = await checkRateLimit(`chat:${ip}`, 25, 10 * 60_000);
  if (!limitResult.allowed) {
    return NextResponse.json(
      {
        error: "Too many chat requests. Please try again shortly.",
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
    const mapped = mapAnalyzeError(err, "api/chat");
    return NextResponse.json(
      { error: mapped.message, ...(mapped.code ? { code: mapped.code } : {}) },
      { status: mapped.statusCode }
    );
  }
  const { repoUrl, commitSha, language, audienceMode, messages } = parsed.data;

  const encoder = new TextEncoder();
  const streamAbort = new AbortController();

  const onRequestAbort = () => streamAbort.abort();
  if (request.signal.aborted) {
    streamAbort.abort();
  } else {
    request.signal.addEventListener("abort", onRequestAbort, { once: true });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatStreamEvent) => {
        if (streamAbort.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // Stream already closed by client
        }
      };

      try {
        const chatSignal = AbortSignal.any([
          streamAbort.signal,
          AbortSignal.timeout(52_000),
        ]);
        await streamRepositoryChat(
          {
            repoUrl,
            commitSha,
            language,
            audienceMode,
            messages,
            apiKey,
            signal: chatSignal,
          },
          send
        );
      } catch (err) {
        const mapped = mapAnalyzeError(err, "api/chat");
        send({
          type: "error",
          message: mapped.message,
          code: mapped.code,
          statusCode: mapped.statusCode,
        });
      } finally {
        request.signal.removeEventListener("abort", onRequestAbort);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
    cancel() {
      streamAbort.abort();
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
