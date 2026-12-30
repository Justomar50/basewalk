"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AnalyzedGitHistoryResult,
  AudienceMode,
} from "@basewalk/core/schemas";
import { getUiCopy } from "@/lib/i18n";
import { isSafeGitHubUrl } from "@/lib/hooks";
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  HistoryIcon,
  RefreshIcon,
  ShieldCheckIcon,
} from "@/components/Icons";
import {
  localizeApiErrorMessage,
  readStoredByokApiKey,
} from "@/lib/localize-error";

interface GitHistorySectionProps {
  repoFullName: string;
  language: "en" | "ar";
  audienceMode: AudienceMode;
}

type Momentum = AnalyzedGitHistoryResult["story"]["momentum"];

const MOMENTUM_STYLES: Record<Momentum, { bgVar: string; textVar: string }> = {
  active: { bgVar: "var(--verified-bg)", textVar: "var(--verified-text)" },
  steady: { bgVar: "var(--accent-soft)", textVar: "var(--accent)" },
  mature: { bgVar: "var(--layer-data-bg)", textVar: "var(--layer-data-text)" },
  early: {
    bgVar: "var(--layer-interface-bg)",
    textVar: "var(--layer-interface-text)",
  },
};

function formatEraNumber(n: number): string {
  return String(n).padStart(2, "0");
}

export function GitHistorySection({
  repoFullName,
  language,
  audienceMode,
}: GitHistorySectionProps) {
  const isRtl = language === "ar";
  const t = getUiCopy(language);

  const [result, setResult] = useState<AnalyzedGitHistoryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setResult(null);
    setLoading(false);
    setError(null);
  }, [repoFullName, language, audienceMode]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleGenerate = useCallback(
    async (forceRefresh = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);

      const apiKey = readStoredByokApiKey();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (apiKey) {
        headers["x-gemini-api-key"] = apiKey;
      }

      try {
        const response = await fetch("/api/history", {
          method: "POST",
          headers,
          body: JSON.stringify({
            repoUrl: repoFullName,
            language,
            audienceMode,
            forceRefresh,
          }),
          signal: controller.signal,
        });

        const payload = (await response.json().catch(() => null)) as
          | AnalyzedGitHistoryResult
          | { error?: string; code?: string }
          | null;

        if (abortRef.current !== controller) return;

        if (!response.ok || !payload || !("story" in payload)) {
          const rawMessage =
            payload && "error" in payload && typeof payload.error === "string"
              ? payload.error
              : "Failed to analyze repository history.";
          const code =
            payload && "code" in payload && typeof payload.code === "string"
              ? payload.code
              : undefined;
          setError(localizeApiErrorMessage(rawMessage, code, isRtl));
          return;
        }

        setResult(payload);
      } catch (err) {
        if (abortRef.current !== controller) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          localizeApiErrorMessage(
            "Unexpected network error while analyzing Git history.",
            undefined,
            isRtl
          )
        );
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [repoFullName, language, audienceMode, isRtl]
  );

  const momentumStyle = result
    ? MOMENTUM_STYLES[result.story.momentum]
    : null;
  const momentumLabel = result
    ? t.history.momentum[result.story.momentum]
    : null;

  return (
    <section
      id="section-history"
      className="scroll-mt-20 space-y-6 border-t border-[var(--border-subtle)] pt-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          {t.history.heading}
        </h2>
        {result && !loading && (
          <button
            type="button"
            onClick={() => void handleGenerate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            <span>{t.history.regenerate}</span>
          </button>
        )}
      </div>

      {/* Initial State */}
      {!result && !loading && !error && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent)]">
                <HistoryIcon className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {t.history.initialTitle}
                </h3>
                <p className="max-w-[56ch] text-sm leading-relaxed text-[var(--text-secondary)]">
                  {t.history.initialDescription}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerate(false)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent-solid)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-colors hover:bg-[var(--accent-solid-hover)]"
            >
              <HistoryIcon className="h-3.5 w-3.5" />
              <span>{t.history.generateCta}</span>
            </button>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div aria-live="polite" className="space-y-6 py-2">
          <div className="flex items-center gap-3">
            <span className="animate-bw-pulse-dot h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent-solid)]" />
            <p className="text-xs font-medium text-[var(--text-primary)]">
              {t.history.loadingMessage}
            </p>
          </div>

          <div className="space-y-6 border-s border-[var(--border-subtle)] ps-6">
            {[0, 1, 2].map((item) => (
              <div key={item} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-8 animate-pulse rounded bg-[var(--bg-surface)]" />
                  <div className="h-4 w-44 animate-pulse rounded bg-[var(--bg-surface)]" />
                </div>
                <div className="h-3 w-full max-w-xl animate-pulse rounded bg-[var(--bg-surface)]" />
                <div className="h-3 w-4/5 max-w-lg animate-pulse rounded bg-[var(--bg-surface)]" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div
          role="alert"
          className="flex flex-col gap-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger-text)]" />
            <p className="text-sm leading-relaxed text-[var(--danger-text)]">
              {error}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerate(false)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-solid)]"
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            <span>{t.history.retry}</span>
          </button>
        </div>
      )}

      {/* Loaded State */}
      {result && !loading && (
        <div className="space-y-8">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {momentumStyle && momentumLabel && (
                <span
                  className="inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: momentumStyle.bgVar,
                    color: momentumStyle.textVar,
                  }}
                >
                  {momentumLabel}
                </span>
              )}

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                <span>
                  {result.stats.commitsAnalyzed} {t.history.commitsUnit}
                </span>
                <span aria-hidden="true">/</span>
                <span>
                  {result.stats.releasesAnalyzed} {t.history.releasesUnit}
                </span>
                {result.stats.totalMilestoneCommits > 0 && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="inline-flex items-center gap-1 text-[var(--verified-text)]">
                      <ShieldCheckIcon className="h-3 w-3 shrink-0" />
                      {result.stats.verifiedMilestoneCommits}/
                      {result.stats.totalMilestoneCommits}{" "}
                      {t.history.verifiedCommitsUnit}
                    </span>
                  </>
                )}
              </div>
            </div>

            <h3 className="font-display text-lg font-semibold leading-snug text-[var(--text-primary)] sm:text-xl">
              {result.story.headline}
            </h3>
            <p className="max-w-[66ch] text-[15px] leading-[1.75] text-[var(--text-secondary)]">
              {result.story.evolutionSummary}
            </p>
          </div>

          {/* Vertical Editorial Changelog Timeline */}
          <ol className="space-y-9 border-s border-[var(--border-subtle)] ps-6">
            {result.story.eras.map((era) => (
              <li key={era.eraNumber} className="relative space-y-3.5">
                <span
                  aria-hidden="true"
                  className="absolute -start-[29px] top-1.5 h-2 w-2 rounded-full bg-[var(--accent-solid)] ring-4 ring-[var(--bg-canvas)]"
                />

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-[var(--accent)] tabular-nums">
                      {formatEraNumber(era.eraNumber)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-[var(--border-strong)]"
                    >
                      /
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {era.dateRange}
                    </span>
                  </div>
                  <h4 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    {era.title}
                  </h4>
                </div>

                <p className="max-w-[64ch] text-[14.5px] leading-[1.75] text-[var(--text-secondary)]">
                  {era.narrative}
                </p>

                {era.keyDecisions.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {t.history.keyDecisions}
                    </p>
                    <ul className="space-y-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                      {era.keyDecisions.map((decision, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--border-strong)]" />
                          <span>{decision}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {era.milestoneCommits.length > 0 && (
                  <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)]/55">
                    {era.milestoneCommits.map((commit, idx) => {
                      const hasSafeLink =
                        commit.verified && isSafeGitHubUrl(commit.htmlUrl);

                      if (hasSafeLink) {
                        return (
                          <li key={`${commit.sha}-${idx}`}>
                            <a
                              href={commit.htmlUrl}
                              target="_blank"
                              rel="noreferrer"
                              title={commit.summary}
                              className="group flex w-full items-center gap-3 px-3.5 py-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)]"
                            >
                              <span className="inline-flex shrink-0 items-center gap-2 font-mono text-[11px] font-medium text-[var(--accent)]">
                                <span
                                  aria-hidden="true"
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--verified-text)]"
                                />
                                <bdi dir="ltr">{commit.sha}</bdi>
                              </span>

                              <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                                {commit.summary}
                              </span>

                              <ExternalLinkIcon className="h-3 w-3 shrink-0 text-[var(--text-muted)] transition-colors group-hover:text-[var(--accent)]" />
                            </a>
                          </li>
                        );
                      }

                      return (
                        <li
                          key={`${commit.sha}-${idx}`}
                          title={commit.summary}
                          className="flex w-full items-center gap-3 px-3.5 py-2 text-xs text-[var(--text-muted)]"
                        >
                          <span className="inline-flex shrink-0 items-center gap-2 font-mono text-[11px]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--border-strong)]"
                            />
                            <bdi dir="ltr">{commit.sha}</bdi>
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {commit.summary}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
