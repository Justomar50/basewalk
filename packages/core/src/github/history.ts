import { BasewalkError } from "../errors";
import type { RepoMetadata } from "../schemas/walkthrough";

export interface GitCommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  date: string;
  htmlUrl: string;
}

export interface GitReleaseSummary {
  tagName: string;
  name: string;
  publishedAt: string;
  body: string;
  htmlUrl: string;
}

export interface RepoGitHistory {
  commits: GitCommitSummary[];
  releases: GitReleaseSummary[];
  estimatedTotalCommits?: number;
}

const COMMITS_PER_PAGE = 40;
const RELEASES_PER_PAGE = 10;
const MAX_COMMIT_MESSAGE_CHARS = 240;
const MAX_RELEASE_BODY_CHARS = 300;

function combineSignals(
  timeoutMs: number,
  callerSignal?: AbortSignal
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!callerSignal) return timeoutSignal;
  return AbortSignal.any([callerSignal, timeoutSignal]);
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

function mapGitHubHistoryError(res: Response, fullName: string): BasewalkError {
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
      "Access denied by GitHub while fetching commit history (HTTP 403).",
      403,
      "GITHUB_FETCH_ERROR"
    );
  }
  return new BasewalkError(
    `Failed while fetching commit history (HTTP ${res.status}).`,
    502,
    "GITHUB_FETCH_ERROR"
  );
}

function trimCommitMessage(raw: string): string {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, 2);

  const joined = lines.join("\n");
  if (joined.length <= MAX_COMMIT_MESSAGE_CHARS) {
    return joined;
  }
  return `${joined.slice(0, MAX_COMMIT_MESSAGE_CHARS - 3).trimEnd()}...`;
}

function trimReleaseBody(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw.trim().replace(/\r\n/g, "\n");
  if (cleaned.length <= MAX_RELEASE_BODY_CHARS) {
    return cleaned;
  }
  return `${cleaned.slice(0, MAX_RELEASE_BODY_CHARS - 3).trimEnd()}...`;
}

function parseEstimatedTotalCommits(linkHeader: string | null): number | undefined {
  if (!linkHeader) return undefined;
  const match = linkHeader.match(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="last"/i);
  if (!match?.[1]) return undefined;
  const lastPage = Number.parseInt(match[1], 10);
  if (!Number.isFinite(lastPage) || lastPage <= 0) return undefined;
  return lastPage * COMMITS_PER_PAGE;
}

interface RawGitHubCommit {
  sha?: string;
  html_url?: string;
  commit?: {
    message?: string;
    author?: {
      name?: string;
      date?: string;
    };
  };
  author?: {
    login?: string;
  } | null;
}

interface RawGitHubRelease {
  tag_name?: string;
  name?: string | null;
  published_at?: string | null;
  created_at?: string | null;
  body?: string | null;
  html_url?: string;
}

/**
 * Fetches recent commit history and releases from GitHub in parallel.
 */
export async function fetchGitHubHistory(
  metadata: RepoMetadata,
  options?: { githubToken?: string; signal?: AbortSignal }
): Promise<RepoGitHistory> {
  const headers = buildGitHubHeaders(options?.githubToken);
  const encodedOwner = encodeURIComponent(metadata.owner);
  const encodedRepo = encodeURIComponent(metadata.repo);
  const encodedBranch = encodeURIComponent(metadata.defaultBranch);

  const commitsUrl = `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/commits?sha=${encodedBranch}&per_page=${COMMITS_PER_PAGE}`;
  const releasesUrl = `https://api.github.com/repos/${encodedOwner}/${encodedRepo}/releases?per_page=${RELEASES_PER_PAGE}`;

  const [commitsRes, releasesRes] = await Promise.all([
    fetch(commitsUrl, {
      headers,
      signal: combineSignals(10_000, options?.signal),
    }),
    fetch(releasesUrl, {
      headers,
      signal: combineSignals(10_000, options?.signal),
    }).catch((err: unknown) => {
      if (options?.signal?.aborted) {
        throw err;
      }
      return null;
    }),
  ]);

  if (!commitsRes.ok) {
    throw mapGitHubHistoryError(commitsRes, metadata.fullName);
  }

  const rawCommits = (await commitsRes.json()) as RawGitHubCommit[];
  const commits: GitCommitSummary[] = Array.isArray(rawCommits)
    ? rawCommits
        .filter((item): item is RawGitHubCommit & { sha: string } =>
          typeof item.sha === "string" && item.sha.length >= 7
        )
        .map((item) => ({
          sha: item.sha,
          shortSha: item.sha.slice(0, 7),
          message: trimCommitMessage(item.commit?.message ?? ""),
          authorName:
            item.commit?.author?.name?.trim() ||
            item.author?.login?.trim() ||
            "Unknown",
          date: item.commit?.author?.date ?? "",
          htmlUrl:
            item.html_url ||
            `${metadata.htmlUrl.replace(/\/$/, "")}/commit/${item.sha}`,
        }))
    : [];

  let releases: GitReleaseSummary[] = [];
  if (releasesRes && releasesRes.ok) {
    try {
      const rawReleases = (await releasesRes.json()) as RawGitHubRelease[];
      if (Array.isArray(rawReleases)) {
        releases = rawReleases
          .filter(
            (item): item is RawGitHubRelease & { tag_name: string } =>
              typeof item.tag_name === "string" && item.tag_name.length > 0
          )
          .map((item) => ({
            tagName: item.tag_name,
            name: item.name?.trim() || item.tag_name,
            publishedAt: item.published_at || item.created_at || "",
            body: trimReleaseBody(item.body),
            htmlUrl:
              item.html_url ||
              `${metadata.htmlUrl.replace(/\/$/, "")}/releases/tag/${encodeURIComponent(item.tag_name)}`,
          }));
      }
    } catch {
      releases = [];
    }
  }

  const estimatedTotalCommits = parseEstimatedTotalCommits(
    commitsRes.headers.get("link")
  );

  return {
    commits,
    releases,
    ...(estimatedTotalCommits !== undefined ? { estimatedTotalCommits } : {}),
  };
}
