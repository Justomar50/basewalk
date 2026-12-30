import type { FetchedRepository } from "./fetcher";

const MAX_CACHED_REPOS = 20;
const MAX_CACHE_TOTAL_BYTES = 60 * 1024 * 1024; // 60 MB aggregate ceiling
const CONTEXT_TTL_MS = 30 * 60_000;

interface CachedRepoEntry {
  repo: FetchedRepository;
  cachedAt: number;
  totalBytes: number;
}

const repoContextCache = new Map<string, CachedRepoEntry>();
let aggregateCachedBytes = 0;

function computeRepoBytes(repo: FetchedRepository): number {
  let bytes = 0;
  for (const file of repo.files.values()) {
    bytes += file.sizeBytes;
  }
  return bytes;
}

function deleteEntry(key: string): void {
  const existing = repoContextCache.get(key);
  if (!existing) return;
  aggregateCachedBytes = Math.max(0, aggregateCachedBytes - existing.totalBytes);
  repoContextCache.delete(key);
}

/**
 * Stores a fetched repository snapshot in a bounded in-memory LRU cache
 * capped by both entry count and aggregate file bytes.
 */
export function putRepoContext(repo: FetchedRepository): void {
  const key = repo.metadata.fullName.toLowerCase();
  deleteEntry(key);

  const totalBytes = computeRepoBytes(repo);
  if (totalBytes > MAX_CACHE_TOTAL_BYTES) {
    return;
  }

  while (
    repoContextCache.size >= MAX_CACHED_REPOS ||
    aggregateCachedBytes + totalBytes > MAX_CACHE_TOTAL_BYTES
  ) {
    const oldestKey = repoContextCache.keys().next().value;
    if (oldestKey === undefined) break;
    deleteEntry(oldestKey);
  }

  repoContextCache.set(key, {
    repo,
    cachedAt: Date.now(),
    totalBytes,
  });
  aggregateCachedBytes += totalBytes;
}

/**
 * Retrieves a cached repository snapshot by fullName (and optional commitSha).
 * Refreshes LRU recency on hit and evicts expired entries.
 */
export function getRepoContext(
  fullName: string,
  commitSha?: string
): FetchedRepository | null {
  const key = fullName.toLowerCase();
  const entry = repoContextCache.get(key);
  if (!entry) return null;

  if (Date.now() - entry.cachedAt > CONTEXT_TTL_MS) {
    deleteEntry(key);
    return null;
  }

  const normalizedSha = commitSha?.trim().toLowerCase();
  if (
    normalizedSha &&
    entry.repo.metadata.latestCommitSha.toLowerCase() !== normalizedSha
  ) {
    return null;
  }

  // Refresh recency without double-counting aggregate bytes
  repoContextCache.delete(key);
  repoContextCache.set(key, entry);

  return entry.repo;
}
