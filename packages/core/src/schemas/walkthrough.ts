import { z } from "zod";

export type WalkthroughLanguage = "en" | "ar";

export const AudienceModeSchema = z.enum(["beginner", "developer", "founder"]);
export type AudienceMode = z.infer<typeof AudienceModeSchema>;

export const StepLayerSchema = z.enum([
  "interface",
  "logic",
  "data",
  "infrastructure",
  "config",
]);
export type StepLayer = z.infer<typeof StepLayerSchema>;

export interface RepoMetadata {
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

export const StoryUserJourneyStepSchema = z.object({
  step: z.number().int().positive(),
  action: z.string().min(1),
  outcome: z.string().min(1),
  linkedTourStep: z.number().int().positive().optional(),
});

export const StoryGlossaryItemSchema = z.object({
  term: z.string().min(1),
  plainMeaning: z.string().min(1),
});

export const StorySchema = z.object({
  oneLiner: z.string().min(1),
  problemSolved: z.string().min(1),
  mentalModel: z.string().min(1),
  whoUsesIt: z.array(z.string().min(1)).min(1).max(4),
  userJourney: z.array(StoryUserJourneyStepSchema).min(0).max(6),
  glossary: z.array(StoryGlossaryItemSchema).max(6),
});

export const LLMCitationSchema = z.object({
  filePath: z.string().min(1),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
});

export const CitationSchema = LLMCitationSchema.extend({
  snippet: z.string().optional(),
  verified: z.boolean().default(false),
  requestedEndLine: z.number().int().positive().optional(),
  truncated: z.boolean().optional(),
});

export const LLMTourStepSchema = z.object({
  stepNumber: z.number().int().positive(),
  title: z.string().min(1),
  layer: StepLayerSchema.default("logic"),
  plainSummary: z.string().min(1),
  explanation: z.string().min(1),
  whyItMatters: z.string().min(1),
  handoff: z.string().optional(),
  citations: z.array(LLMCitationSchema),
});

export const TourStepSchema = LLMTourStepSchema.extend({
  citations: z.array(CitationSchema),
});

export const LLMEnvVarSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  required: z.boolean().default(true),
  example: z.string().optional(),
  whereToGet: z.string().optional(),
  impactIfMissing: z.string().optional(),
});

export const EnvVarSchema = LLMEnvVarSchema.extend({
  verified: z.boolean().optional(),
});

export const SetupStepSchema = z.object({
  title: z.string().min(1),
  command: z.string().optional(),
  notes: z.string().optional(),
});

export const LLMSetupGuideSchema = z.object({
  difficulty: z.enum(["quick", "moderate", "involved"]).default("moderate"),
  estimatedMinutes: z.number().int().positive().optional(),
  expectedOutcome: z.string().optional(),
  prerequisites: z.array(z.string()),
  envVars: z.array(LLMEnvVarSchema),
  steps: z.array(SetupStepSchema),
  sourceFiles: z.array(z.string()),
});

export const SetupGuideSchema = LLMSetupGuideSchema.extend({
  envVars: z.array(EnvVarSchema),
});

export const LLMWalkthroughResultSchema = z.object({
  story: StorySchema,
  tldr: z.string().min(1),
  architectureMermaid: z.string().optional(),
  tourSteps: z.array(LLMTourStepSchema).min(3).max(8),
  setupGuide: LLMSetupGuideSchema,
});

export const WalkthroughResultSchema = z.object({
  story: StorySchema,
  tldr: z.string().min(1),
  architectureMermaid: z.string().optional(),
  tourSteps: z.array(TourStepSchema).min(1),
  setupGuide: SetupGuideSchema,
});

export type Story = z.infer<typeof StorySchema>;
export type LLMCitation = z.infer<typeof LLMCitationSchema>;
export type Citation = z.infer<typeof CitationSchema>;
export type LLMTourStep = z.infer<typeof LLMTourStepSchema>;
export type TourStep = z.infer<typeof TourStepSchema>;
export type EnvVar = z.infer<typeof EnvVarSchema>;
export type SetupGuide = z.infer<typeof SetupGuideSchema>;
export type LLMWalkthroughResult = z.infer<typeof LLMWalkthroughResultSchema>;
export type WalkthroughResult = z.infer<typeof WalkthroughResultSchema>;

export interface AnalyzedRepositoryResult {
  metadata: RepoMetadata;
  language: WalkthroughLanguage;
  audienceMode: AudienceMode;
  modelUsed: string;
  walkthrough: WalkthroughResult;
  onboardingMarkdown: string;
  fileTree?: string[];
  stats: {
    totalFilesInRepo: number;
    analyzedFilesCount: number;
    totalCitations: number;
    verifiedCitations: number;
  };
}

export type AnalysisStage =
  | "checking_cache"
  | "fetching_repo"
  | "analyzing"
  | "verifying";

export interface PartialWalkthrough {
  story?: {
    oneLiner?: string;
    problemSolved?: string;
    mentalModel?: string;
    whoUsesIt?: Array<string | undefined>;
    userJourney?: Array<{
      step?: number;
      action?: string;
      outcome?: string;
      linkedTourStep?: number;
    }>;
    glossary?: Array<{
      term?: string;
      plainMeaning?: string;
    }>;
  };
  tldr?: string;
  architectureMermaid?: string;
  tourSteps?: Array<{
    stepNumber?: number;
    title?: string;
    layer?: StepLayer;
    plainSummary?: string;
    explanation?: string;
    whyItMatters?: string;
    handoff?: string;
    citations?: Array<{
      filePath?: string;
      startLine?: number;
      endLine?: number;
    }>;
  }>;
  setupGuide?: {
    difficulty?: "quick" | "moderate" | "involved";
    estimatedMinutes?: number;
    expectedOutcome?: string;
    prerequisites?: string[];
    envVars?: Array<{
      name?: string;
      description?: string;
      required?: boolean;
      example?: string;
      whereToGet?: string;
      impactIfMissing?: string;
    }>;
    steps?: Array<{
      title?: string;
      command?: string;
      notes?: string;
    }>;
    sourceFiles?: string[];
  };
}

export type AnalysisStreamEvent =
  | {
      type: "stage";
      stage: AnalysisStage;
      message: string;
      metadata?: RepoMetadata;
    }
  | {
      type: "partial";
      partial: PartialWalkthrough;
    }
  | {
      type: "partial_reset";
    }
  | {
      type: "complete";
      cached: boolean;
      result: AnalyzedRepositoryResult;
    }
  | {
      type: "error";
      message: string;
      code?: string;
      statusCode?: number;
    };

export const HistoryCommitRefSchema = z.object({
  sha: z.string().min(7),
  summary: z.string().min(1),
  htmlUrl: z.string().optional(),
  verified: z.boolean().default(false),
});

export const HistoryEraSchema = z.object({
  eraNumber: z.number().int().positive(),
  title: z.string().min(1),
  dateRange: z.string().min(1),
  narrative: z.string().min(1),
  keyDecisions: z.array(z.string().min(1)).min(0).max(4),
  milestoneCommits: z.array(HistoryCommitRefSchema).max(5),
});

export const GitStoryResultSchema = z.object({
  headline: z.string().min(1),
  evolutionSummary: z.string().min(1),
  momentum: z.enum(["active", "steady", "mature", "early"]),
  eras: z.array(HistoryEraSchema).min(1).max(6),
});

export type HistoryCommitRef = z.infer<typeof HistoryCommitRefSchema>;
export type HistoryEra = z.infer<typeof HistoryEraSchema>;
export type GitStoryResult = z.infer<typeof GitStoryResultSchema>;

export interface AnalyzedGitHistoryResult {
  metadata: RepoMetadata;
  language: WalkthroughLanguage;
  audienceMode: AudienceMode;
  modelUsed: string;
  story: GitStoryResult;
  stats: {
    commitsAnalyzed: number;
    releasesAnalyzed: number;
    estimatedTotalCommits?: number;
    totalMilestoneCommits: number;
    verifiedMilestoneCommits: number;
  };
}

export const ChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(2000),
});

export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export type ChatStreamEvent =
  | { type: "delta"; text: string }
  | { type: "citations"; citations: Citation[] }
  | { type: "done" }
  | { type: "error"; message: string; code?: string; statusCode?: number };
