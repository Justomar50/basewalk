import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type SupportedLanguage = "en" | "ar";
export type AudienceMode = "beginner" | "developer" | "founder";
export type JobStatus =
  | "queued"
  | "fetching"
  | "analyzing"
  | "verifying"
  | "completed"
  | "failed";

export interface RepositoryRecord {
  id: string;
  owner: string;
  name: string;
  full_name: string;
  description: string | null;
  default_branch: string;
  latest_commit_sha: string | null;
  primary_language: string | null;
  stars_count: number;
  is_private: boolean;
  created_at: string;
  updated_at: string;
}

export interface WalkthroughRecord {
  id: string;
  repository_id: string;
  commit_sha: string;
  language: SupportedLanguage;
  audience_mode: AudienceMode;
  story: Record<string, unknown> | null;
  tldr: string;
  architecture_mermaid: string | null;
  setup_guide: Record<string, unknown>;
  tour_steps: unknown[];
  file_tree?: string[] | null;
  onboarding_markdown: string;
  model_used: string;
  created_at: string;
}

export interface AnalysisJobRecord {
  id: string;
  repository_id: string;
  commit_sha: string;
  language: SupportedLanguage;
  audience_mode: AudienceMode;
  status: JobStatus;
  progress_pct: number;
  current_stage: string | null;
  error_message: string | null;
  walkthrough_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface RepoFileRecord {
  id: string;
  repository_id: string;
  commit_sha: string;
  path: string;
  language: string | null;
  size_bytes: number;
  content_hash: string;
  created_at: string;
}

export function createServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables."
    );
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const timeoutSignal = AbortSignal.timeout(4_500);
        const signal = init?.signal
          ? AbortSignal.any([init.signal, timeoutSignal])
          : timeoutSignal;
        return fetch(input, { ...init, signal });
      },
    },
  });
}

export * from "./cache";
