import {
  fetchGitHubMetadataAndSha,
  getRepoContext,
  isSensitiveOrIgnoredPath,
  parseGitHubRepoInput,
  type Citation,
} from "@basewalk/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, mapAnalyzeError } from "@/lib/analyze-route-utils";
import { checkRateLimit } from "@/lib/rate-limit";

export const maxDuration = 30;
export const runtime = "nodejs";

const MAX_FILE_BYTES = 120 * 1024;
const MAX_LINES_RETURNED = 400;
const MAX_TREE_PATHS = 250;

const FileRequestSchema = z.object({
  repoUrl: z.string().min(3).max(300),
  commitSha: z
    .string()
    .regex(/^[0-9a-f]{7,40}$/i, "Invalid commit SHA format.")
    .optional(),
  filePath: z.string().max(320).optional(),
  listOnly: z.boolean().optional().default(false),
});

function buildGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Basewalk-Analyzer/0.1",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function readLimitedBuffer(
  res: Response,
  maxBytes: number
): Promise<Buffer | null> {
  if (!res.body) {
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.byteLength <= maxBytes ? buf : null;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, total);
}

function buildCitationFromContent(
  filePath: string,
  content: string
): { citation: Citation; totalLines: number } {
  if (content === "") {
    return {
      citation: {
        filePath,
        startLine: 1,
        endLine: 1,
        snippet: "",
        verified: true,
      },
      totalLines: 0,
    };
  }

  const lines = content.split(/\r?\n/);
  const totalLines = lines.length;
  const endLine = Math.min(totalLines, MAX_LINES_RETURNED);
  const snippet = lines.slice(0, endLine).join("\n");
  const truncated = totalLines > endLine;

  return {
    citation: {
      filePath,
      startLine: 1,
      endLine,
      snippet,
      verified: true,
      ...(truncated ? { requestedEndLine: totalLines, truncated: true } : {}),
    },
    totalLines,
  };
}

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

  const parsed = FileRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request body." },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const limitResult = await checkRateLimit(`file:${ip}`, 40, 10 * 60_000);
  if (!limitResult.allowed) {
    return NextResponse.json(
      {
        error: "Too many file inspection requests. Please try again shortly.",
        code: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limitResult.retryAfterSeconds) },
      }
    );
  }

  try {
    const parsedRepo = parseGitHubRepoInput(parsed.data.repoUrl);
    const pinnedSha = parsed.data.commitSha;
    const cachedRepo = getRepoContext(parsedRepo.fullName, pinnedSha);

    if (parsed.data.listOnly) {
      if (cachedRepo) {
        return NextResponse.json(
          {
            fileTree: cachedRepo.allPaths.slice(0, MAX_TREE_PATHS),
            truncated: cachedRepo.allPaths.length > MAX_TREE_PATHS,
          },
          { status: 200 }
        );
      }

      const metadata = await fetchGitHubMetadataAndSha(parsedRepo, {
        signal: request.signal,
        commitSha: pinnedSha,
      });

      const targetSha = pinnedSha ?? metadata.latestCommitSha;
      const treeRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(metadata.owner)}/${encodeURIComponent(metadata.repo)}/git/trees/${encodeURIComponent(targetSha)}?recursive=1`,
        {
          headers: buildGitHubHeaders(),
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
        }
      );

      if (!treeRes.ok) {
        if (
          treeRes.status === 429 ||
          (treeRes.status === 403 &&
            treeRes.headers.get("x-ratelimit-remaining") === "0")
        ) {
          return NextResponse.json(
            {
              error:
                "GitHub API rate limit exceeded. Please try again shortly.",
              code: "GITHUB_RATE_LIMIT",
            },
            { status: 429 }
          );
        }
        if (treeRes.status === 404) {
          return NextResponse.json(
            { error: "Repository file tree not found.", code: "REPO_NOT_FOUND" },
            { status: 404 }
          );
        }
        if (treeRes.status === 403) {
          return NextResponse.json(
            { error: "Access denied by GitHub.", code: "GITHUB_FETCH_ERROR" },
            { status: 403 }
          );
        }
        return NextResponse.json(
          { error: "Failed to load repository file tree." },
          { status: 502 }
        );
      }

      const treeJson = (await treeRes.json()) as {
        tree?: Array<{ path?: string; type?: string }>;
        truncated?: boolean;
      };

      const fileTree = (treeJson.tree ?? [])
        .filter(
          (entry): entry is { path: string; type: string } =>
            entry.type === "blob" &&
            typeof entry.path === "string" &&
            !isSensitiveOrIgnoredPath(entry.path)
        )
        .map((entry) => entry.path)
        .sort((a, b) => a.localeCompare(b))
        .slice(0, MAX_TREE_PATHS);

      return NextResponse.json(
        { fileTree, truncated: Boolean(treeJson.truncated) },
        { status: 200 }
      );
    }

    const rawFilePath = parsed.data.filePath?.trim();
    if (!rawFilePath) {
      return NextResponse.json(
        { error: "filePath is required when listOnly is false." },
        { status: 400 }
      );
    }

    const normalizedPath = rawFilePath
      .replace(/\\/g, "/")
      .split("/")
      .filter((seg) => seg !== "" && seg !== ".")
      .join("/");

    if (isSensitiveOrIgnoredPath(normalizedPath)) {
      return NextResponse.json(
        { error: "This file cannot be inspected." },
        { status: 403 }
      );
    }

    if (cachedRepo) {
      const exact = cachedRepo.files.get(normalizedPath);
      if (exact) {
        return NextResponse.json(
          buildCitationFromContent(exact.path, exact.content),
          { status: 200 }
        );
      }
      const lower = normalizedPath.toLowerCase();
      for (const [p, f] of cachedRepo.files.entries()) {
        if (p.toLowerCase() === lower) {
          return NextResponse.json(
            buildCitationFromContent(f.path, f.content),
            { status: 200 }
          );
        }
      }
    }

    const metadata =
      cachedRepo?.metadata ??
      (await fetchGitHubMetadataAndSha(parsedRepo, {
        signal: request.signal,
        commitSha: pinnedSha,
      }));

    const sha = pinnedSha ?? metadata.latestCommitSha ?? metadata.defaultBranch;
    const encodedPath = normalizedPath
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(metadata.owner)}/${encodeURIComponent(metadata.repo)}/${encodeURIComponent(sha)}/${encodedPath}`;

    const rawRes = await fetch(rawUrl, {
      headers: buildGitHubHeaders(),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
    });

    if (!rawRes.ok) {
      return NextResponse.json(
        { error: "File not found in this repository." },
        { status: rawRes.status === 404 ? 404 : 502 }
      );
    }

    const contentLengthHeader = rawRes.headers.get("content-length");
    if (contentLengthHeader) {
      const declared = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declared) && declared > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: "File is too large to inspect inline." },
          { status: 413 }
        );
      }
    }

    const buffer = await readLimitedBuffer(rawRes, MAX_FILE_BYTES);
    if (!buffer) {
      return NextResponse.json(
        { error: "File is too large to inspect inline." },
        { status: 413 }
      );
    }
    if (buffer.includes(0)) {
      return NextResponse.json(
        { error: "Binary files cannot be inspected inline." },
        { status: 415 }
      );
    }

    const content = buffer.toString("utf8");
    return NextResponse.json(
      buildCitationFromContent(normalizedPath, content),
      { status: 200 }
    );
  } catch (err) {
    const mapped = mapAnalyzeError(err, "api/file");
    return NextResponse.json(
      {
        error: mapped.message,
        ...(mapped.code ? { code: mapped.code } : {}),
      },
      { status: mapped.statusCode }
    );
  }
}
