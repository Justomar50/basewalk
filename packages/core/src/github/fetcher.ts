import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import tar from "tar-stream";
import { BasewalkError } from "../errors";
import type { RepoMetadata } from "../schemas/walkthrough";
import { scoreFile } from "./ranker";
import type { ParsedGitHubRepo } from "./url";

export interface RepoFile {
  path: string;
  content: string;
  sizeBytes: number;
}

export interface FetchedRepository {
  metadata: RepoMetadata;
  allPaths: string[];
  files: Map<string, RepoFile>;
}

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "out",
  "vendor",
  "__pycache__",
  ".venv",
  "venv",
  "coverage",
  "target",
  ".turbo",
  ".cache",
  ".idea",
  ".vscode",
]);

const IGNORED_FILENAMES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  "bun.lock",
  "cargo.lock",
  "poetry.lock",
  "gemfile.lock",
  "composer.lock",
  "go.sum",
  "uv.lock",
  "flake.lock",
  "podfile.lock",
  "mix.lock",
  ".ds_store",
  ".npmrc",
  ".pypirc",
  ".netrc",
  "id_rsa",
  "id_ed25519",
  "credentials.json",
]);

const IGNORED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".bmp",
  ".svg",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".otf",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".7z",
  ".rar",
  ".mp4",
  ".mp3",
  ".wav",
  ".mov",
  ".webm",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".wasm",
  ".pyc",
  ".class",
  ".jar",
  ".map",
  ".snap",
  ".sqlite",
  ".db",
  ".csv",
  ".ipynb",
  ".pem",
  ".key",
  ".p12",
  ".pfx",
  ".jks",
  ".tfstate",
]);

const ALLOWED_TARBALL_HOSTS = new Set([
  "codeload.github.com",
  "objects.githubusercontent.com",
  "github.com",
  "api.github.com",
]);

const MAX_REPO_SIZE_KB = 750_000; // ~732 MB git history pre-check; tarball stream enforces strict 25 MB compressed / 60 MB decompressed caps
const MAX_COMPRESSED_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_DECOMPRESSED_BYTES = 60 * 1024 * 1024; // 60 MB
const MAX_AGGREGATE_FILE_BYTES = 12 * 1024 * 1024; // 12 MB retained in RAM
const MAX_FILE_BYTES = 120_000; // 120 KB per file
const MAX_RETAINED_FILES = 250;
const MAX_ALL_PATHS = 10_000;

function combineSignals(
  timeoutMs: number,
  callerSignal?: AbortSignal
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!callerSignal) return timeoutSignal;
  return AbortSignal.any([callerSignal, timeoutSignal]);
}

function createByteLimitTransform(maxBytes: number, label: string): Transform {
  let seen = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      seen += chunk.length;
      if (seen > maxBytes) {
        callback(
          new BasewalkError(
            `Repository archive exceeded ${label} size limit.`,
            413,
            "ARCHIVE_LIMIT_EXCEEDED"
          )
        );
        return;
      }
      callback(null, chunk);
    },
  });
}

const ALLOWED_ENV_FILENAMES = new Set([
  ".env.example",
  ".env.sample",
  ".env.template",
  ".env.dist",
]);

function shouldIgnorePath(relativePath: string): boolean {
  const segments = relativePath.split("/");
  for (const seg of segments.slice(0, -1)) {
    if (IGNORED_DIRS.has(seg.toLowerCase())) return true;
  }

  const filename = (segments[segments.length - 1] ?? "").toLowerCase();
  if (!filename || IGNORED_FILENAMES.has(filename)) return true;
  if (
    (filename === ".env" || filename.startsWith(".env.")) &&
    !ALLOWED_ENV_FILENAMES.has(filename)
  ) {
    return true;
  }
  if (
    filename.endsWith(".min.js") ||
    filename.endsWith(".min.mjs") ||
    filename.endsWith(".min.css")
  ) {
    return true;
  }

  const dotIdx = filename.lastIndexOf(".");
  if (dotIdx !== -1) {
    const ext = filename.slice(dotIdx);
    if (IGNORED_EXTENSIONS.has(ext)) return true;
  }

  return false;
}

/**
 * Returns true if a repository path is a sensitive file (like .env / .env.local),
 * ignored directory/binary, or contains path traversal segments.
 */
export function isSensitiveOrIgnoredPath(relativePath: string): boolean {
  const cleaned = relativePath.trim().replace(/\\/g, "/");
  if (
    !cleaned ||
    cleaned.startsWith("/") ||
    /[\x00-\x1f]/.test(cleaned) ||
    cleaned.split("/").some((seg) => seg === "..")
  ) {
    return true;
  }
  return shouldIgnorePath(cleaned);
}

function isLikelyBinary(buffer: Buffer): boolean {
  const sampleLen = Math.min(buffer.length, 4096);
  if (sampleLen === 0) return false;

  if (
    sampleLen >= 2 &&
    ((buffer[0] === 0xff && buffer[1] === 0xfe) ||
      (buffer[0] === 0xfe && buffer[1] === 0xff))
  ) {
    return true;
  }

  let suspiciousControls = 0;
  for (let i = 0; i < sampleLen; i++) {
    const byte = buffer[i] ?? 0;
    if (byte === 0) return true;
    if (byte < 9 || (byte >= 14 && byte <= 31)) {
      suspiciousControls++;
    }
  }

  return suspiciousControls / sampleLen > 0.1;
}

function buildGitHubHeaders(githubToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Basewalk-Analyzer/0.1",
  };
  const token = githubToken ?? process.env.GITHUB_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function mapGitHubError(
  res: Response,
  fullName: string,
  context: string
): BasewalkError {
  if (res.status === 401) {
    return new BasewalkError(
      "Invalid GITHUB_TOKEN credentials.",
      401,
      "GITHUB_AUTH_ERROR"
    );
  }
  if (res.status === 404) {
    return new BasewalkError(
      `Repository "${fullName}" was not found or is private.`,
      404,
      "REPO_NOT_FOUND"
    );
  }
  if (res.status === 409) {
    return new BasewalkError(
      `Repository "${fullName}" is empty.`,
      400,
      "EMPTY_REPO"
    );
  }
  if (
    res.status === 429 ||
    (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0")
  ) {
    return new BasewalkError(
      "GitHub API rate limit exceeded. Add GITHUB_TOKEN in .env to increase the limit.",
      429,
      "GITHUB_RATE_LIMIT"
    );
  }
  if (res.status === 403) {
    return new BasewalkError(
      `Access denied by GitHub while ${context} (HTTP 403).`,
      403,
      "GITHUB_FETCH_ERROR"
    );
  }
  return new BasewalkError(
    `Failed while ${context} (HTTP ${res.status}).`,
    502,
    "GITHUB_FETCH_ERROR"
  );
}

async function fetchTarballSafe(
  tarballApiUrl: string,
  headers: Record<string, string>,
  signal: AbortSignal
): Promise<Response> {
  let currentUrl = tarballApiUrl;
  let currentHeaders = headers;

  for (let hop = 0; hop < 3; hop++) {
    const res = await fetch(currentUrl, {
      headers: currentHeaders,
      redirect: "manual",
      signal,
    });

    if (
      res.status === 301 ||
      res.status === 302 ||
      res.status === 307 ||
      res.status === 308
    ) {
      const location = res.headers.get("location");
      if (!location) {
        throw new BasewalkError(
          "GitHub tarball redirect missing Location header.",
          502,
          "GITHUB_FETCH_ERROR"
        );
      }

      const nextUrl = new URL(location, currentUrl);
      if (
        nextUrl.protocol !== "https:" ||
        !ALLOWED_TARBALL_HOSTS.has(nextUrl.hostname.toLowerCase())
      ) {
        throw new BasewalkError(
          "Blocked unexpected redirect host during repository download.",
          502,
          "GITHUB_FETCH_ERROR"
        );
      }

      currentUrl = nextUrl.toString();
      currentHeaders =
        nextUrl.hostname.toLowerCase() === "api.github.com"
          ? headers
          : { "User-Agent": "Basewalk-Analyzer/0.1" };
      continue;
    }

    return res;
  }

  throw new BasewalkError(
    "Too many redirects while downloading repository archive.",
    502,
    "GITHUB_FETCH_ERROR"
  );
}

/**
 * Fetches repository metadata and latest commit SHA on the default branch.
 * Used before tarball download so Commit-SHA cache hits avoid all archive bandwidth.
 */
export async function fetchGitHubMetadataAndSha(
  parsed: ParsedGitHubRepo,
  options?: { githubToken?: string; signal?: AbortSignal; commitSha?: string }
): Promise<RepoMetadata> {
  const headers = buildGitHubHeaders(options?.githubToken);
  const encodedOwner = encodeURIComponent(parsed.owner);
  const encodedRepo = encodeURIComponent(parsed.repo);

  const repoRes = await fetch(
    `https://api.github.com/repos/${encodedOwner}/${encodedRepo}`,
    {
      headers,
      signal: combineSignals(10_000, options?.signal),
    }
  );

  if (!repoRes.ok) {
    throw mapGitHubError(repoRes, parsed.fullName, "fetching repository metadata");
  }

  const repoJson = (await repoRes.json()) as {
    description: string | null;
    default_branch: string;
    language: string | null;
    stargazers_count: number;
    private: boolean;
    html_url: string;
    size?: number;
    created_at?: string | null;
  };

  if (repoJson.private === true) {
    throw new BasewalkError(
      "Private repositories are not supported in public mode.",
      403,
      "GITHUB_FETCH_ERROR"
    );
  }

  if ((repoJson.size ?? 0) > MAX_REPO_SIZE_KB) {
    throw new BasewalkError(
      `Repository "${parsed.fullName}" is too large (${Math.round((repoJson.size ?? 0) / 1024)} MB). Maximum supported size is ${Math.round(MAX_REPO_SIZE_KB / 1024)} MB.`,
      413,
      "REPO_TOO_LARGE"
    );
  }

  const defaultBranch = repoJson.default_branch || "main";
  const pinnedSha =
    options?.commitSha && /^[0-9a-f]{7,40}$/i.test(options.commitSha.trim())
      ? options.commitSha.trim()
      : undefined;

  let shaText = pinnedSha ?? "";
  if (!shaText) {
    const encodedBranch = encodeURIComponent(defaultBranch);

    const commitRes = await fetch(
      `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/commits/${encodedBranch}`,
      {
        headers: {
          ...headers,
          Accept: "application/vnd.github.sha",
        },
        signal: combineSignals(10_000, options?.signal),
      }
    );

    if (!commitRes.ok) {
      throw mapGitHubError(
        commitRes,
        parsed.fullName,
        "fetching latest commit SHA"
      );
    }

    shaText = (await commitRes.text()).trim();
    if (!/^[0-9a-f]{7,40}$/i.test(shaText)) {
      throw new BasewalkError(
        "Could not resolve latest commit SHA from GitHub.",
        502,
        "GITHUB_FETCH_ERROR"
      );
    }
  }
  const latestCommitSha = shaText;

  return {
    owner: parsed.owner,
    repo: parsed.repo,
    fullName: parsed.fullName,
    description: repoJson.description,
    defaultBranch,
    latestCommitSha,
    primaryLanguage: repoJson.language,
    starsCount: repoJson.stargazers_count ?? 0,
    isPrivate: Boolean(repoJson.private),
    htmlUrl: repoJson.html_url || parsed.url,
    createdAt: repoJson.created_at ?? null,
  };
}

/**
 * Downloads and stream-extracts prioritized source files from a repository tarball.
 */
export async function fetchGitHubTarball(
  metadata: RepoMetadata,
  options?: { githubToken?: string; signal?: AbortSignal }
): Promise<{ allPaths: string[]; files: Map<string, RepoFile> }> {
  const headers = buildGitHubHeaders(options?.githubToken);
  const encodedOwner = encodeURIComponent(metadata.owner);
  const encodedRepo = encodeURIComponent(metadata.repo);
  const encodedRef = encodeURIComponent(
    metadata.latestCommitSha || metadata.defaultBranch
  );

  const tarballSignal = combineSignals(30_000, options?.signal);

  const tarballRes = await fetchTarballSafe(
    `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/tarball/${encodedRef}`,
    headers,
    tarballSignal
  );

  if (!tarballRes.ok || !tarballRes.body) {
    throw mapGitHubError(
      tarballRes,
      metadata.fullName,
      "downloading repository archive"
    );
  }

  const allPaths: string[] = [];
  const files = new Map<string, RepoFile>();
  const retainedScores = new Map<string, number>();
  let aggregateBytes = 0;

  function findLowestScoredKey(): { path: string; score: number } | null {
    let lowestPath: string | null = null;
    let lowestScore = Infinity;
    for (const [path, score] of retainedScores.entries()) {
      if (score < lowestScore) {
        lowestScore = score;
        lowestPath = path;
      }
    }
    return lowestPath ? { path: lowestPath, score: lowestScore } : null;
  }

  function tryRetainFile(relativePath: string, buf: Buffer): void {
    const content = buf.toString("utf8");
    const incomingScore = scoreFile({
      path: relativePath,
      content,
      sizeBytes: buf.length,
    });

    while (
      files.size >= MAX_RETAINED_FILES ||
      aggregateBytes + buf.length > MAX_AGGREGATE_FILE_BYTES
    ) {
      const lowest = findLowestScoredKey();
      if (!lowest || incomingScore <= lowest.score) {
        return;
      }
      const evicted = files.get(lowest.path);
      if (evicted) {
        aggregateBytes -= evicted.sizeBytes;
      }
      files.delete(lowest.path);
      retainedScores.delete(lowest.path);
    }

    files.set(relativePath, {
      path: relativePath,
      content,
      sizeBytes: buf.length,
    });
    retainedScores.set(relativePath, incomingScore);
    aggregateBytes += buf.length;
  }

  const extract = tar.extract();

  extract.on("entry", (header, stream, next) => {
    const slashIdx = header.name.indexOf("/");
    const relativePath =
      slashIdx >= 0 ? header.name.slice(slashIdx + 1) : header.name;

    if (
      header.type !== "file" ||
      !relativePath ||
      shouldIgnorePath(relativePath)
    ) {
      stream.resume();
      next();
      return;
    }

    if (allPaths.length < MAX_ALL_PATHS) {
      allPaths.push(relativePath);
    }

    if ((header.size ?? 0) > MAX_FILE_BYTES) {
      stream.resume();
      next();
      return;
    }

    if (files.size >= MAX_RETAINED_FILES) {
      const lowest = findLowestScoredKey();
      const estimatedScore = scoreFile({
        path: relativePath,
        content: "",
        sizeBytes: header.size ?? 1000,
      });
      if (lowest && estimatedScore <= lowest.score) {
        stream.resume();
        next();
        return;
      }
    }

    const chunks: Buffer[] = [];
    let totalLen = 0;

    stream.on("data", (chunk: unknown) => {
      const buf = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(chunk as Uint8Array);
      totalLen += buf.length;
      if (totalLen <= MAX_FILE_BYTES) {
        chunks.push(buf);
      }
    });

    stream.on("end", () => {
      if (totalLen <= MAX_FILE_BYTES) {
        const buf = Buffer.concat(chunks);
        if (!isLikelyBinary(buf)) {
          tryRetainFile(relativePath, buf);
        }
      }
      next();
    });

    stream.on("error", (err) => {
      extract.destroy(err);
    });
  });

  const nodeStream = Readable.fromWeb(
    tarballRes.body as Parameters<typeof Readable.fromWeb>[0]
  );

  await pipeline(
    nodeStream,
    createByteLimitTransform(MAX_COMPRESSED_BYTES, "compressed"),
    createGunzip(),
    createByteLimitTransform(MAX_DECOMPRESSED_BYTES, "decompressed"),
    extract,
    { signal: tarballSignal }
  );

  allPaths.sort();
  return { allPaths, files };
}

export async function fetchGitHubRepository(
  parsed: ParsedGitHubRepo,
  options?: { githubToken?: string; signal?: AbortSignal; commitSha?: string }
): Promise<FetchedRepository> {
  const metadata = await fetchGitHubMetadataAndSha(parsed, options);
  const { allPaths, files } = await fetchGitHubTarball(metadata, options);
  return { metadata, allPaths, files };
}
