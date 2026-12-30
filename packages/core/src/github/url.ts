import { BasewalkError } from "../errors";

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  fullName: string;
  url: string;
}

const OWNER_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const REPO_REGEX = /^[a-zA-Z0-9._-]{1,100}$/;

function validateOwnerAndRepo(owner: string, repo: string): ParsedGitHubRepo {
  const cleanRepo = repo.replace(/\.git$/i, "");

  if (
    !owner ||
    !cleanRepo ||
    owner === "." ||
    owner === ".." ||
    cleanRepo === "." ||
    cleanRepo === ".." ||
    owner.includes("%") ||
    cleanRepo.includes("%") ||
    owner.includes("/") ||
    cleanRepo.includes("/") ||
    !OWNER_REGEX.test(owner) ||
    !REPO_REGEX.test(cleanRepo)
  ) {
    throw new BasewalkError(
      "Invalid GitHub owner or repository name.",
      400,
      "INVALID_REPO_URL"
    );
  }

  return {
    owner,
    repo: cleanRepo,
    fullName: `${owner}/${cleanRepo}`,
    url: `https://github.com/${owner}/${cleanRepo}`,
  };
}

/**
 * Parses either a full GitHub URL (https://github.com/owner/repo)
 * or shorthand (owner/repo) into strictly validated repo coordinates.
 */
export function parseGitHubRepoInput(input: string): ParsedGitHubRepo {
  const trimmed = input.trim().replace(/\/+$/, "");

  if (!trimmed || trimmed.length > 300) {
    throw new BasewalkError(
      "Invalid GitHub repository URL or owner/repo format.",
      400,
      "INVALID_REPO_URL"
    );
  }

  // Shorthand owner/repo (no protocol, no github.com prefix)
  if (!trimmed.includes("://") && !trimmed.toLowerCase().startsWith("github.com/") && !trimmed.toLowerCase().startsWith("www.github.com/")) {
    const parts = trimmed.split("/");
    if (parts.length !== 2) {
      throw new BasewalkError(
        "Invalid GitHub repository URL or owner/repo format.",
        400,
        "INVALID_REPO_URL"
      );
    }
    const owner = parts[0] ?? "";
    const repo = parts[1] ?? "";
    return validateOwnerAndRepo(owner, repo);
  }

  let parsed: URL;
  try {
    parsed = new URL(
      trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? trimmed
        : `https://${trimmed}`
    );
  } catch {
    throw new BasewalkError(
      "Invalid GitHub repository URL or owner/repo format.",
      400,
      "INVALID_REPO_URL"
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new BasewalkError(
      "Only HTTP/HTTPS GitHub URLs are supported.",
      400,
      "INVALID_REPO_URL"
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    throw new BasewalkError(
      "Only github.com repositories are supported right now.",
      400,
      "INVALID_REPO_URL"
    );
  }

  // Reject percent-encoded traversal in raw pathname before splitting
  if (/%2e|%2f|%5c/i.test(parsed.pathname)) {
    throw new BasewalkError(
      "Invalid characters in GitHub repository path.",
      400,
      "INVALID_REPO_URL"
    );
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  const owner = segments[0];
  const repo = segments[1];

  if (!owner || !repo) {
    throw new BasewalkError(
      "GitHub URL must include both owner and repository name.",
      400,
      "INVALID_REPO_URL"
    );
  }

  return validateOwnerAndRepo(owner, repo);
}
