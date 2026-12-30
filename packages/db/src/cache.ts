import {
  createServiceClient,
  type AudienceMode,
  type SupportedLanguage,
} from "./index";

export interface CachedRepoMetadata {
  owner: string;
  repo: string;
  fullName: string;
  description: string | null;
  defaultBranch: string;
  latestCommitSha: string;
  primaryLanguage: string | null;
  starsCount: number;
  isPrivate: boolean;
  htmlUrl: string;
  createdAt?: string | null;
}

export type CachedStepLayer =
  | "interface"
  | "logic"
  | "data"
  | "infrastructure"
  | "config";

export interface CachedStory {
  oneLiner: string;
  problemSolved: string;
  mentalModel: string;
  whoUsesIt: string[];
  userJourney: Array<{
    step: number;
    action: string;
    outcome: string;
    linkedTourStep?: number;
  }>;
  glossary: Array<{
    term: string;
    plainMeaning: string;
  }>;
}

export interface CachedCitation {
  filePath: string;
  startLine: number;
  endLine: number;
  snippet?: string;
  verified: boolean;
  requestedEndLine?: number;
  truncated?: boolean;
}

export interface CachedTourStep {
  stepNumber: number;
  title: string;
  layer: CachedStepLayer;
  plainSummary: string;
  explanation: string;
  whyItMatters: string;
  handoff?: string;
  citations: CachedCitation[];
}

export interface CachedSetupGuide {
  difficulty: "quick" | "moderate" | "involved";
  estimatedMinutes?: number;
  expectedOutcome?: string;
  prerequisites: string[];
  envVars: Array<{
    name: string;
    description: string;
    required: boolean;
    example?: string;
    whereToGet?: string;
    impactIfMissing?: string;
    verified?: boolean;
  }>;
  steps: Array<{
    title: string;
    command?: string;
    notes?: string;
  }>;
  sourceFiles: string[];
}

export interface CachedWalkthroughData {
  story: CachedStory;
  tldr: string;
  architectureMermaid?: string;
  tourSteps: CachedTourStep[];
  setupGuide: CachedSetupGuide;
}

export interface CachedAnalyzedRepository {
  metadata: CachedRepoMetadata;
  language: SupportedLanguage;
  audienceMode: AudienceMode;
  modelUsed: string;
  walkthrough: CachedWalkthroughData;
  onboardingMarkdown: string;
  fileTree?: string[];
  stats: {
    totalFilesInRepo: number;
    analyzedFilesCount: number;
    totalCitations: number;
    verifiedCitations: number;
  };
}

function buildFallbackStory(tldr: string): CachedStory {
  const clean = tldr.trim() || "Software repository walkthrough.";
  return {
    oneLiner: clean,
    problemSolved: clean,
    mentalModel: clean,
    whoUsesIt: ["Developers and teams working with this repository"],
    userJourney: [
      {
        step: 1,
        action: "Explore the entry points",
        outcome: "Understand how inputs enter the project",
        linkedTourStep: 1,
      },
      {
        step: 2,
        action: "Follow the core workflow",
        outcome: "See how the main modules collaborate",
      },
    ],
    glossary: [],
  };
}

function normalizeCachedTourSteps(raw: unknown): CachedTourStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const step = (item ?? {}) as Partial<CachedTourStep>;
    const explanation =
      typeof step.explanation === "string" ? step.explanation : "";
    const plainSummary =
      typeof step.plainSummary === "string" && step.plainSummary.trim()
        ? step.plainSummary
        : explanation;
    const layer: CachedStepLayer =
      step.layer === "interface" ||
      step.layer === "logic" ||
      step.layer === "data" ||
      step.layer === "infrastructure" ||
      step.layer === "config"
        ? step.layer
        : "logic";

    return {
      stepNumber:
        typeof step.stepNumber === "number" ? step.stepNumber : idx + 1,
      title: typeof step.title === "string" ? step.title : `Step ${idx + 1}`,
      layer,
      plainSummary,
      explanation,
      whyItMatters:
        typeof step.whyItMatters === "string" ? step.whyItMatters : "",
      ...(typeof step.handoff === "string" ? { handoff: step.handoff } : {}),
      citations: Array.isArray(step.citations) ? step.citations : [],
    };
  });
}

function normalizeCachedSetupGuide(raw: unknown): CachedSetupGuide {
  const guide = (raw ?? {}) as Partial<CachedSetupGuide>;
  const difficulty =
    guide.difficulty === "quick" ||
    guide.difficulty === "moderate" ||
    guide.difficulty === "involved"
      ? guide.difficulty
      : "moderate";

  return {
    difficulty,
    ...(typeof guide.estimatedMinutes === "number"
      ? { estimatedMinutes: guide.estimatedMinutes }
      : {}),
    ...(typeof guide.expectedOutcome === "string"
      ? { expectedOutcome: guide.expectedOutcome }
      : {}),
    prerequisites: Array.isArray(guide.prerequisites)
      ? guide.prerequisites
      : [],
    envVars: Array.isArray(guide.envVars) ? guide.envVars : [],
    steps: Array.isArray(guide.steps) ? guide.steps : [],
    sourceFiles: Array.isArray(guide.sourceFiles) ? guide.sourceFiles : [],
  };
}

function isValidCachedStory(raw: unknown): raw is CachedStory {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const s = raw as Record<string, unknown>;
  return (
    typeof s.oneLiner === "string" &&
    s.oneLiner.length > 0 &&
    typeof s.problemSolved === "string" &&
    typeof s.mentalModel === "string" &&
    Array.isArray(s.whoUsesIt) &&
    Array.isArray(s.userJourney) &&
    Array.isArray(s.glossary)
  );
}

function isValidCachedGitStory(
  raw: unknown
): raw is CachedGitHistoryResult["story"] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const s = raw as Record<string, unknown>;
  return (
    typeof s.headline === "string" &&
    typeof s.evolutionSummary === "string" &&
    (s.momentum === "active" ||
      s.momentum === "steady" ||
      s.momentum === "mature" ||
      s.momentum === "early") &&
    Array.isArray(s.eras) &&
    s.eras.length > 0
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

function isMissingFileTreeColumnError(
  err: { code?: string; message?: string } | null | undefined
): boolean {
  if (!err) return false;
  return (
    err.code === "42703" ||
    err.code === "PGRST204" ||
    /file_tree/i.test(err.message ?? "")
  );
}

export async function getCachedWalkthrough(params: {
  owner: string;
  repo: string;
  commitSha?: string;
  language: SupportedLanguage;
  audienceMode?: AudienceMode;
}): Promise<CachedAnalyzedRepository | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = createServiceClient();
    const fullNameLower = `${params.owner}/${params.repo}`.toLowerCase();
    const requestedAudienceMode: AudienceMode =
      params.audienceMode ?? "beginner";

    const { data: repoRow, error: repoErr } = await supabase
      .from("repositories")
      .select(
        "id, owner, name, description, default_branch, latest_commit_sha, primary_language, stars_count, is_private"
      )
      .eq("full_name", fullNameLower)
      .eq("is_private", false)
      .maybeSingle();

    if (repoErr || !repoRow) return null;

    const baseColumns =
      "commit_sha, language, audience_mode, story, tldr, architecture_mermaid, setup_guide, tour_steps, onboarding_markdown, model_used, total_files_count, analyzed_files_count";

    const runWalkthroughQuery = (columns: string) => {
      let query = supabase
        .from("walkthroughs")
        .select(columns)
        .eq("repository_id", repoRow.id)
        .eq("language", params.language)
        .eq("audience_mode", requestedAudienceMode);

      if (params.commitSha) {
        query = query.eq("commit_sha", params.commitSha);
      } else {
        query = query.order("created_at", { ascending: false }).limit(1);
      }

      return query.maybeSingle();
    };

    let { data: wtRow, error: wtErr } = await runWalkthroughQuery(
      `${baseColumns}, file_tree`
    );

    if (wtErr && isMissingFileTreeColumnError(wtErr)) {
      const retry = await runWalkthroughQuery(baseColumns);
      wtRow = retry.data;
      wtErr = retry.error;
    }

    if (wtErr || !wtRow) return null;

    const wtRecord = wtRow as unknown as Record<string, unknown>;
    const tourSteps = normalizeCachedTourSteps(wtRecord.tour_steps);
    if (tourSteps.length === 0) return null;
    const setupGuide = normalizeCachedSetupGuide(wtRecord.setup_guide);
    const story: CachedStory = isValidCachedStory(wtRecord.story)
      ? wtRecord.story
      : buildFallbackStory(String(wtRecord.tldr ?? ""));

    let totalCitations = 0;
    let verifiedCitations = 0;
    for (const step of tourSteps) {
      for (const c of step.citations ?? []) {
        totalCitations++;
        if (c.verified) verifiedCitations++;
      }
    }

    const owner = String(repoRow.owner);
    const repo = String(repoRow.name);
    const resolvedAudienceMode: AudienceMode =
      wtRecord.audience_mode === "developer" ||
      wtRecord.audience_mode === "founder"
        ? wtRecord.audience_mode
        : "beginner";

    const cachedFileTree = Array.isArray(wtRecord.file_tree)
      ? wtRecord.file_tree.filter((p): p is string => typeof p === "string")
      : undefined;

    return {
      metadata: {
        owner,
        repo,
        fullName: `${owner}/${repo}`,
        description: repoRow.description ?? null,
        defaultBranch: repoRow.default_branch ?? "main",
        latestCommitSha:
          typeof wtRecord.commit_sha === "string"
            ? wtRecord.commit_sha
            : (repoRow.latest_commit_sha ?? "main"),
        primaryLanguage: repoRow.primary_language ?? null,
        starsCount: repoRow.stars_count ?? 0,
        isPrivate: Boolean(repoRow.is_private),
        htmlUrl: `https://github.com/${owner}/${repo}`,
      },
      language: wtRecord.language as SupportedLanguage,
      audienceMode: resolvedAudienceMode,
      modelUsed: String(wtRecord.model_used ?? "unknown"),
      walkthrough: {
        story,
        tldr: String(wtRecord.tldr ?? ""),
        architectureMermaid:
          typeof wtRecord.architecture_mermaid === "string"
            ? wtRecord.architecture_mermaid
            : undefined,
        tourSteps,
        setupGuide,
      },
      onboardingMarkdown: String(wtRecord.onboarding_markdown ?? ""),
      ...(cachedFileTree && cachedFileTree.length > 0
        ? { fileTree: cachedFileTree }
        : {}),
      stats: {
        totalFilesInRepo:
          typeof wtRecord.total_files_count === "number"
            ? wtRecord.total_files_count
            : 0,
        analyzedFilesCount:
          typeof wtRecord.analyzed_files_count === "number"
            ? wtRecord.analyzed_files_count
            : 0,
        totalCitations,
        verifiedCitations,
      },
    };
  } catch (err) {
    console.warn("[db/cache] Failed to read cached walkthrough:", err);
    return null;
  }
}

export async function saveCachedWalkthrough(
  result: CachedAnalyzedRepository,
  audienceModeOverride?: AudienceMode
): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const supabase = createServiceClient();
    const fullNameLower = result.metadata.fullName.toLowerCase();
    const effectiveAudienceMode: AudienceMode =
      audienceModeOverride ?? result.audienceMode ?? "beginner";

    const { data: existingRepo } = await supabase
      .from("repositories")
      .select("id")
      .eq("full_name", fullNameLower)
      .maybeSingle();

    let repositoryId: string;

    if (existingRepo?.id) {
      repositoryId = existingRepo.id as string;
      const { error: updateErr } = await supabase
        .from("repositories")
        .update({
          description: result.metadata.description,
          default_branch: result.metadata.defaultBranch,
          latest_commit_sha: result.metadata.latestCommitSha,
          primary_language: result.metadata.primaryLanguage,
          stars_count: result.metadata.starsCount,
          is_private: result.metadata.isPrivate,
        })
        .eq("id", repositoryId);
      if (updateErr) {
        console.warn("[db/cache] Failed to update repository metadata:", updateErr);
      }
    } else {
      const { data: insertedRepo, error: insertErr } = await supabase
        .from("repositories")
        .insert({
          owner: result.metadata.owner,
          name: result.metadata.repo,
          description: result.metadata.description,
          default_branch: result.metadata.defaultBranch,
          latest_commit_sha: result.metadata.latestCommitSha,
          primary_language: result.metadata.primaryLanguage,
          stars_count: result.metadata.starsCount,
          is_private: result.metadata.isPrivate,
        })
        .select("id")
        .single();

      if (insertErr || !insertedRepo?.id) {
        if (insertErr?.code === "23505") {
          const { data: racedRepo, error: raceSelectErr } = await supabase
            .from("repositories")
            .select("id")
            .eq("full_name", fullNameLower)
            .maybeSingle();

          if (raceSelectErr || !racedRepo?.id) {
            console.warn(
              "[db/cache] Failed to resolve concurrent repository insert:",
              raceSelectErr
            );
            return;
          }
          repositoryId = racedRepo.id as string;
        } else {
          console.warn("[db/cache] Failed to insert repository:", insertErr);
          return;
        }
      } else {
        repositoryId = insertedRepo.id as string;
      }
    }

    const baseUpsertRow = {
      repository_id: repositoryId,
      commit_sha: result.metadata.latestCommitSha,
      language: result.language,
      audience_mode: effectiveAudienceMode,
      story: result.walkthrough.story,
      tldr: result.walkthrough.tldr,
      architecture_mermaid: result.walkthrough.architectureMermaid ?? null,
      setup_guide: result.walkthrough.setupGuide,
      tour_steps: result.walkthrough.tourSteps,
      onboarding_markdown: result.onboardingMarkdown,
      model_used: result.modelUsed,
      total_files_count: result.stats.totalFilesInRepo,
      analyzed_files_count: result.stats.analyzedFilesCount,
    };

    const rowWithFileTree = {
      ...baseUpsertRow,
      file_tree:
        Array.isArray(result.fileTree) && result.fileTree.length > 0
          ? result.fileTree.slice(0, 250)
          : null,
    };

    let { error: wtErr } = await supabase
      .from("walkthroughs")
      .upsert(rowWithFileTree, {
        onConflict: "repository_id,commit_sha,language,audience_mode",
      });

    if (wtErr && isMissingFileTreeColumnError(wtErr)) {
      const retry = await supabase
        .from("walkthroughs")
        .upsert(baseUpsertRow, {
          onConflict: "repository_id,commit_sha,language,audience_mode",
        });
      wtErr = retry.error;
    }

    if (wtErr) {
      console.warn("[db/cache] Failed to upsert walkthrough:", wtErr);
    }
  } catch (err) {
    console.warn("[db/cache] Failed to save cached walkthrough:", err);
  }
}

export interface CachedGitHistoryResult {
  metadata: CachedRepoMetadata;
  language: SupportedLanguage;
  audienceMode: AudienceMode;
  modelUsed: string;
  story: {
    headline: string;
    evolutionSummary: string;
    momentum: "active" | "steady" | "mature" | "early";
    eras: Array<{
      eraNumber: number;
      title: string;
      dateRange: string;
      narrative: string;
      keyDecisions: string[];
      milestoneCommits: Array<{
        sha: string;
        summary: string;
        htmlUrl?: string;
        verified: boolean;
      }>;
    }>;
  };
  stats: {
    commitsAnalyzed: number;
    releasesAnalyzed: number;
    estimatedTotalCommits?: number;
    totalMilestoneCommits: number;
    verifiedMilestoneCommits: number;
  };
}

export async function getCachedGitHistory(params: {
  owner: string;
  repo: string;
  commitSha?: string;
  language: SupportedLanguage;
  audienceMode?: AudienceMode;
}): Promise<CachedGitHistoryResult | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = createServiceClient();
    const fullNameLower = `${params.owner}/${params.repo}`.toLowerCase();
    const requestedAudienceMode: AudienceMode =
      params.audienceMode ?? "beginner";

    const { data: repoRow, error: repoErr } = await supabase
      .from("repositories")
      .select(
        "id, owner, name, description, default_branch, latest_commit_sha, primary_language, stars_count, is_private"
      )
      .eq("full_name", fullNameLower)
      .eq("is_private", false)
      .maybeSingle();

    if (repoErr || !repoRow) return null;

    let query = supabase
      .from("git_histories")
      .select(
        "commit_sha, language, audience_mode, story, stats, model_used"
      )
      .eq("repository_id", repoRow.id)
      .eq("language", params.language)
      .eq("audience_mode", requestedAudienceMode);

    if (params.commitSha) {
      query = query.eq("commit_sha", params.commitSha);
    } else {
      query = query.order("created_at", { ascending: false }).limit(1);
    }

    const { data: histRow, error: histErr } = await query.maybeSingle();
    if (histErr || !histRow || !isValidCachedGitStory(histRow.story)) {
      return null;
    }

    const owner = String(repoRow.owner);
    const repo = String(repoRow.name);

    return {
      metadata: {
        owner,
        repo,
        fullName: `${owner}/${repo}`,
        description: repoRow.description ?? null,
        defaultBranch: repoRow.default_branch ?? "main",
        latestCommitSha:
          histRow.commit_sha ?? repoRow.latest_commit_sha ?? "main",
        primaryLanguage: repoRow.primary_language ?? null,
        starsCount: repoRow.stars_count ?? 0,
        isPrivate: Boolean(repoRow.is_private),
        htmlUrl: `https://github.com/${owner}/${repo}`,
      },
      language: histRow.language as SupportedLanguage,
      audienceMode:
        histRow.audience_mode === "developer" ||
        histRow.audience_mode === "founder"
          ? histRow.audience_mode
          : "beginner",
      modelUsed: String(histRow.model_used ?? "unknown"),
      story: histRow.story as CachedGitHistoryResult["story"],
      stats: (histRow.stats ?? {
        commitsAnalyzed: 0,
        releasesAnalyzed: 0,
        totalMilestoneCommits: 0,
        verifiedMilestoneCommits: 0,
      }) as CachedGitHistoryResult["stats"],
    };
  } catch (err) {
    console.warn("[db/cache] Failed to read cached git history:", err);
    return null;
  }
}

export async function saveCachedGitHistory(
  result: CachedGitHistoryResult
): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const supabase = createServiceClient();
    const fullNameLower = result.metadata.fullName.toLowerCase();

    const { data: existingRepo } = await supabase
      .from("repositories")
      .select("id")
      .eq("full_name", fullNameLower)
      .maybeSingle();

    let repositoryId: string;
    if (existingRepo?.id) {
      repositoryId = existingRepo.id as string;
    } else {
      const { data: insertedRepo, error: insertErr } = await supabase
        .from("repositories")
        .insert({
          owner: result.metadata.owner,
          name: result.metadata.repo,
          description: result.metadata.description,
          default_branch: result.metadata.defaultBranch,
          latest_commit_sha: result.metadata.latestCommitSha,
          primary_language: result.metadata.primaryLanguage,
          stars_count: result.metadata.starsCount,
          is_private: result.metadata.isPrivate,
        })
        .select("id")
        .single();

      if (insertErr || !insertedRepo?.id) {
        if (insertErr?.code === "23505") {
          const { data: racedRepo } = await supabase
            .from("repositories")
            .select("id")
            .eq("full_name", fullNameLower)
            .maybeSingle();
          if (!racedRepo?.id) return;
          repositoryId = racedRepo.id as string;
        } else {
          console.warn("[db/cache] Failed to insert repository for git history:", insertErr);
          return;
        }
      } else {
        repositoryId = insertedRepo.id as string;
      }
    }

    const { error: upsertErr } = await supabase.from("git_histories").upsert(
      {
        repository_id: repositoryId,
        commit_sha: result.metadata.latestCommitSha,
        language: result.language,
        audience_mode: result.audienceMode,
        story: result.story,
        stats: result.stats,
        model_used: result.modelUsed,
      },
      { onConflict: "repository_id,commit_sha,language,audience_mode" }
    );

    if (upsertErr) {
      console.warn("[db/cache] Failed to upsert git history:", upsertErr);
    }
  } catch (err) {
    console.warn("[db/cache] Failed to save cached git history:", err);
  }
}
