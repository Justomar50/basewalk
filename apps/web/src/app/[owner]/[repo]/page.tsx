import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  parseGitHubRepoInput,
  type AnalyzedRepositoryResult,
  type AudienceMode,
} from "@basewalk/core/schemas";
import { getCachedWalkthrough } from "@basewalk/db";
import { RepoWalkthroughClient } from "@/components/RepoWalkthroughClient";

interface RepoPageProps {
  params: Promise<{ owner: string; repo: string }>;
  searchParams: Promise<{ lang?: string; mode?: string; refresh?: string }>;
}

function parseAudienceMode(mode?: string): AudienceMode {
  if (mode === "developer" || mode === "founder") return mode;
  return "beginner";
}

export async function generateMetadata({
  params,
}: RepoPageProps): Promise<Metadata> {
  const { owner, repo } = await params;
  try {
    const parsed = parseGitHubRepoInput(`${owner}/${repo}`);
    const title = `${parsed.owner}/${parsed.repo} — Basewalk Codebase Walkthrough`;
    const description = `Guided step-by-step codebase walkthrough, verified code citations, and local setup guide for ${parsed.owner}/${parsed.repo}.`;
    return {
      title,
      description,
      openGraph: {
        type: "article",
        siteName: "Basewalk",
        title,
        description,
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
    };
  } catch {
    return {
      title: "Repository Not Found — Basewalk",
      description: "Invalid or unsupported GitHub repository path.",
    };
  }
}

export default async function RepoWalkthroughPage({
  params,
  searchParams,
}: RepoPageProps) {
  const { owner, repo } = await params;
  const { lang, mode, refresh } = await searchParams;

  let parsed: { owner: string; repo: string };
  try {
    parsed = parseGitHubRepoInput(`${owner}/${repo}`);
  } catch {
    notFound();
  }

  const language: "en" | "ar" = lang === "ar" ? "ar" : "en";
  const audienceMode: AudienceMode = parseAudienceMode(mode);
  const forceRefresh = refresh === "1";

  const cached = forceRefresh
    ? null
    : ((await getCachedWalkthrough({
        owner: parsed.owner,
        repo: parsed.repo,
        language,
        audienceMode,
      })) as AnalyzedRepositoryResult | null);

  return (
    <RepoWalkthroughClient
      key={`${parsed.owner}/${parsed.repo}:${language}:${audienceMode}:${forceRefresh ? "refresh" : "cache"}`}
      owner={parsed.owner}
      repo={parsed.repo}
      initialLanguage={language}
      initialAudienceMode={audienceMode}
      initialData={cached}
      initialCached={Boolean(cached)}
      forceRefresh={forceRefresh}
    />
  );
}
