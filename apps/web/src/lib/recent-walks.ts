import type { AudienceMode } from "@basewalk/core/schemas";

export interface RecentWalkEntry {
  owner: string;
  repo: string;
  fullName: string;
  primaryLanguage?: string | null;
  language: "en" | "ar";
  audienceMode: AudienceMode;
  visitedAt: number;
}

const RECENT_WALKS_KEY = "basewalk_recent_walks";
const MAX_RECENT_WALKS = 6;

function isValidRecentWalk(raw: unknown): raw is RecentWalkEntry {
  if (!raw || typeof raw !== "object") return false;
  const item = raw as Record<string, unknown>;
  return (
    typeof item.owner === "string" &&
    item.owner.length > 0 &&
    typeof item.repo === "string" &&
    item.repo.length > 0 &&
    typeof item.fullName === "string" &&
    (item.language === "en" || item.language === "ar") &&
    (item.audienceMode === "beginner" ||
      item.audienceMode === "developer" ||
      item.audienceMode === "founder") &&
    typeof item.visitedAt === "number"
  );
}

export function readRecentWalks(): RecentWalkEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_WALKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRecentWalk).slice(0, MAX_RECENT_WALKS);
  } catch {
    return [];
  }
}

export function recordRecentWalk(
  entry: Omit<RecentWalkEntry, "visitedAt">
): RecentWalkEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const existing = readRecentWalks();
    const key = entry.fullName.toLowerCase();
    const next: RecentWalkEntry[] = [
      { ...entry, visitedAt: Date.now() },
      ...existing.filter((item) => item.fullName.toLowerCase() !== key),
    ].slice(0, MAX_RECENT_WALKS);
    window.localStorage.setItem(RECENT_WALKS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearRecentWalks(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RECENT_WALKS_KEY);
  } catch {
    // Ignore storage failures
  }
}
