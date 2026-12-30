"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AnalysisStage,
  AnalysisStreamEvent,
  AnalyzedRepositoryResult,
  AudienceMode,
  PartialWalkthrough,
  RepoMetadata,
} from "@basewalk/core/schemas";
import { AUDIENCE_MODES, getUiCopy } from "@/lib/i18n";
import { useCopyFeedback } from "@/lib/hooks";
import { recordRecentWalk } from "@/lib/recent-walks";
import { WalkthroughView } from "@/components/WalkthroughView";
import { ThemeToggle } from "@/components/ThemeProvider";
import {
  BYOK_STORAGE_KEY,
  localizeApiErrorMessage,
} from "@/lib/localize-error";
import {
  AlertTriangleIcon,
  BrandMark,
  CheckIcon,
  KeyIcon,
  MenuIcon,
  RefreshIcon,
  ShareIcon,
} from "@/components/Icons";

const STAGE_ORDER: ReadonlyArray<AnalysisStage> = [
  "checking_cache",
  "fetching_repo",
  "analyzing",
  "verifying",
];

interface RepoWalkthroughClientProps {
  owner: string;
  repo: string;
  initialLanguage: "en" | "ar";
  initialAudienceMode: AudienceMode;
  initialData: AnalyzedRepositoryResult | null;
  initialCached?: boolean;
  forceRefresh?: boolean;
}

export function RepoWalkthroughClient({
  owner,
  repo,
  initialLanguage,
  initialAudienceMode,
  initialData,
  initialCached = false,
  forceRefresh = false,
}: RepoWalkthroughClientProps) {
  const router = useRouter();
  const fullName = `${owner}/${repo}`;
  const isRtl = initialLanguage === "ar";
  const t = getUiCopy(initialLanguage);
  const { copied: copiedLink, copy: copyLink } = useCopyFeedback(1800);

  const [result, setResult] = useState<AnalyzedRepositoryResult | null>(
    forceRefresh ? null : initialData
  );
  const [cached, setCached] = useState<boolean>(
    forceRefresh ? false : initialCached
  );
  const [loading, setLoading] = useState<boolean>(
    forceRefresh || !initialData
  );
  const [stage, setStage] = useState<AnalysisStage>("checking_cache");
  const [stageMessage, setStageMessage] = useState<string>(
    t.streaming.initialMessage
  );
  const [liveMetadata, setLiveMetadata] = useState<RepoMetadata | null>(
    initialData?.metadata ?? null
  );
  const [partial, setPartial] = useState<PartialWalkthrough | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(
    null
  );
  const [byokInput, setByokInput] = useState<string>("");
  const [hasSavedApiKey, setHasSavedApiKey] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [isScrollable, setIsScrollable] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const previousResultRef = useRef<AnalyzedRepositoryResult | null>(
    forceRefresh ? null : initialData
  );
  const lastRefreshIntentRef = useRef<boolean>(forceRefresh);

  useEffect(() => {
    document.documentElement.lang = initialLanguage;
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
  }, [initialLanguage, isRtl]);

  useEffect(() => {
    if (!result) {
      setScrollProgress(0);
      setIsScrollable(false);
      return;
    }

    function updateProgress() {
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      if (maxScroll <= 1) {
        setIsScrollable(false);
        setScrollProgress(0);
        return;
      }
      setIsScrollable(true);
      const next = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      setScrollProgress(next);
    }

    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress, { passive: true });

    return () => {
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, [result]);

  useEffect(() => {
    if (!result) return;
    recordRecentWalk({
      owner: result.metadata.owner,
      repo: result.metadata.repo,
      fullName: result.metadata.fullName,
      primaryLanguage: result.metadata.primaryLanguage,
      language: result.language,
      audienceMode: result.audienceMode,
    });
  }, [result]);

  useEffect(() => {
    try {
      setHasSavedApiKey(
        Boolean(sessionStorage.getItem(BYOK_STORAGE_KEY)?.trim())
      );
    } catch {
      // Ignore storage errors
    }
  }, []);

  const runStream = useCallback(
    async (opts?: { refresh?: boolean; overrideApiKey?: string }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const isRefresh = Boolean(opts?.refresh);
      lastRefreshIntentRef.current = isRefresh;

      setLoading(true);
      setError(null);
      setPartial(null);
      if (!isRefresh) {
        setResult(null);
        setCached(false);
      }
      setMobileNavOpen(false);
      setStage("checking_cache");
      setStageMessage(t.streaming.checkingMessage);

      let storedKey = "";
      try {
        storedKey = sessionStorage.getItem(BYOK_STORAGE_KEY) ?? "";
      } catch {
        // Ignore storage errors
      }
      const rawKeyToUse = opts?.overrideApiKey?.trim() || storedKey.trim();
      const apiKeyToUse = /^[\x21-\x7E]{10,256}$/.test(rawKeyToUse)
        ? rawKeyToUse
        : "";

      const processLine = (
        rawLine: string,
        onTerminal: () => void
      ): void => {
        if (abortRef.current !== controller) return;
        const trimmed = rawLine.trim();
        if (!trimmed) return;

        let event: AnalysisStreamEvent;
        try {
          event = JSON.parse(trimmed) as AnalysisStreamEvent;
        } catch {
          return;
        }

        if (event.type === "stage") {
          setStage(event.stage);
          setStageMessage(event.message);
          if (event.metadata) setLiveMetadata(event.metadata);
        } else if (event.type === "partial") {
          setPartial(event.partial);
        } else if (event.type === "partial_reset") {
          setPartial(null);
        } else if (event.type === "complete" && event.result) {
          onTerminal();
          previousResultRef.current = event.result;
          setResult(event.result);
          setCached(event.cached);
          setPartial(null);
          setLoading(false);
        } else if (event.type === "error") {
          onTerminal();
          if (isRefresh && previousResultRef.current) {
            setResult(previousResultRef.current);
          }
          setError({ message: event.message, code: event.code });
          setLoading(false);
        }
      };

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (apiKeyToUse) {
          headers["x-gemini-api-key"] = apiKeyToUse;
        }

        const response = await fetch("/api/analyze/stream", {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            repoUrl: fullName,
            language: initialLanguage,
            audienceMode: initialAudienceMode,
            forceRefresh: Boolean(opts?.refresh),
          }),
        });

        if (abortRef.current !== controller) return;

        if (!response.ok || !response.body) {
          let errMsg = t.streaming.failedToStart;
          let errCode: string | undefined;
          try {
            const json = (await response.json()) as {
              error?: string;
              code?: string;
            };
            if (json.error) errMsg = json.error;
            if (json.code) errCode = json.code;
          } catch {
            // Keep default
          }
          if (abortRef.current !== controller) return;
          setError({ message: errMsg, code: errCode });
          setLoading(false);
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let receivedTerminal = false;
        const markTerminal = () => {
          receivedTerminal = true;
        };

        while (true) {
          const { done, value } = await reader.read();
          if (abortRef.current !== controller) return;

          if (done) {
            buffer += decoder.decode();
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            processLine(rawLine, markTerminal);
          }
        }

        if (buffer.trim()) {
          for (const rawLine of buffer.split("\n")) {
            processLine(rawLine, markTerminal);
          }
        }

        if (abortRef.current !== controller) return;

        if (!receivedTerminal) {
          setError({ message: t.streaming.streamEndedUnexpectedly });
        }
      } catch (err) {
        if (abortRef.current !== controller) return;
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        setError({
          message:
            err instanceof Error ? err.message : t.streaming.networkError,
        });
      } finally {
        if (abortRef.current !== controller) return;
        setLoading(false);
      }
    },
    [
      fullName,
      initialAudienceMode,
      initialLanguage,
      t.streaming.checkingMessage,
      t.streaming.failedToStart,
      t.streaming.networkError,
      t.streaming.streamEndedUnexpectedly,
    ]
  );

  useEffect(() => {
    if (!initialData || forceRefresh) {
      void runStream({ refresh: forceRefresh });
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [initialData, forceRefresh, runStream]);

  function handleLanguageSwitch(nextLang: "en" | "ar") {
    if (nextLang === initialLanguage) return;
    router.push(
      `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}?lang=${nextLang}&mode=${initialAudienceMode}`
    );
  }

  function handleAudienceModeSwitch(nextMode: AudienceMode) {
    if (nextMode === initialAudienceMode) return;
    router.push(
      `/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}?lang=${initialLanguage}&mode=${nextMode}`
    );
  }

  function handleRetryWithKey(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = byokInput.trim();
    if (!cleaned) return;
    if (!/^[\x21-\x7E]{10,256}$/.test(cleaned)) {
      setError({
        message: "Invalid API key format.",
        code: "INVALID_API_KEY",
      });
      return;
    }
    try {
      sessionStorage.setItem(BYOK_STORAGE_KEY, cleaned);
      setHasSavedApiKey(true);
    } catch {
      // Ignore storage errors
    }
    void runStream({
      refresh: lastRefreshIntentRef.current,
      overrideApiKey: cleaned,
    });
  }

  function handleClearSavedApiKey() {
    try {
      sessionStorage.removeItem(BYOK_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setHasSavedApiKey(false);
    setByokInput("");
  }

  const currentStageIndex = STAGE_ORDER.indexOf(stage);

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className={`min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] ${isRtl ? "font-arabic text-right" : "text-left"}`}
    >
      {/* Full-Bleed Sticky Top Docs Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Left: Mobile Drawer Trigger + Brand Breadcrumb */}
          <div className="flex min-w-0 items-center gap-2">
            {result && (
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label={t.header.openNavAria}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] lg:hidden"
              >
                <MenuIcon className="h-4 w-4" />
              </button>
            )}

            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-2 font-display text-sm font-semibold tracking-tight text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]"
            >
              <BrandMark className="h-5 w-5 text-[var(--accent)]" />
              <span className="hidden sm:inline">Basewalk</span>
            </Link>

            <span
              aria-hidden="true"
              className="select-none text-[var(--border-strong)]"
            >
              /
            </span>

            <bdi
              dir="ltr"
              className="min-w-0 truncate font-mono text-xs font-medium text-[var(--text-primary)] sm:text-[13px]"
            >
              {owner}/{repo}
            </bdi>
          </div>

          {/* Center: Segmented Audience Mode Control */}
          <div
            role="group"
            aria-label={t.audience.ariaLabel}
            className="hidden items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-xs md:inline-flex"
          >
            {AUDIENCE_MODES.map((m) => {
              const active = initialAudienceMode === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleAudienceModeSwitch(m.value)}
                  className={`rounded-md px-3 py-1 font-medium transition-all duration-150 ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {isRtl ? m.ar : m.en}
                </button>
              );
            })}
          </div>

          {/* Right: Language Toggle, Divider, Ghost Secondary Controls */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Language Toggle */}
            <div
              role="group"
              aria-label={t.langToggle.ariaLabel}
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={initialLanguage === "en"}
                onClick={() => handleLanguageSwitch("en")}
                className={`rounded-md px-2 py-1 font-medium transition-colors ${
                  initialLanguage === "en"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.langToggle.en}
              </button>
              <button
                type="button"
                aria-pressed={initialLanguage === "ar"}
                onClick={() => handleLanguageSwitch("ar")}
                className={`rounded-md px-2 py-1 font-medium transition-colors ${
                  initialLanguage === "ar"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.langToggle.ar}
              </button>
            </div>

            <span
              aria-hidden="true"
              className="mx-1 h-4 w-px bg-[var(--border-subtle)]"
            />

            {/* Share Link */}
            <button
              type="button"
              onClick={() => void copyLink(window.location.href)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-transparent bg-transparent px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              {copiedLink ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 text-[var(--verified-text)]" />
                  <span className="hidden sm:inline">{t.header.copied}</span>
                </>
              ) : (
                <>
                  <ShareIcon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.header.share}</span>
                </>
              )}
            </button>

            {/* Re-analyze */}
            <button
              type="button"
              disabled={loading}
              onClick={() => void runStream({ refresh: true })}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-transparent bg-transparent px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <RefreshIcon
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span className="hidden xl:inline">{t.header.reanalyze}</span>
            </button>

            {hasSavedApiKey && (
              <button
                type="button"
                onClick={handleClearSavedApiKey}
                title={t.header.clearApiKeyTitle}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-transparent bg-transparent px-2 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <KeyIcon className="h-3.5 w-3.5" />
              </button>
            )}

            <span
              aria-hidden="true"
              className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]"
            />

            <ThemeToggle variant="ghost" isRtl={isRtl} />
          </div>
        </div>

        {/* 2px Copper Reading Progress Bar */}
        {result && isScrollable && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden"
          >
            <div
              className="h-full w-full transition-transform duration-75 ease-out"
              style={{
                backgroundColor: "var(--accent-solid)",
                transform: `scaleX(${scrollProgress})`,
                transformOrigin: isRtl ? "right" : "left",
              }}
            />
          </div>
        )}
      </header>

      {/* Mobile Audience Mode Strip (< md) */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-2 md:hidden">
        <div
          role="group"
          aria-label={t.audience.ariaLabel}
          className="grid grid-cols-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-xs"
        >
          {AUDIENCE_MODES.map((m) => {
            const active = initialAudienceMode === m.value;
            return (
              <button
                key={m.value}
                type="button"
                aria-pressed={active}
                onClick={() => handleAudienceModeSwitch(m.value)}
                className={`rounded-md py-1 font-medium transition-colors ${
                  active
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {isRtl ? m.ar : m.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Streaming Progress inside matching 3-Zone Desktop Shell (no layout jump on completion) */}
      {loading && !result && (
        <div className="mx-auto grid max-w-[1600px] grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)_390px] xl:grid-cols-[248px_minmax(0,1fr)_440px]">
          {/* Left Skeleton Sidebar */}
          <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] flex-col gap-5 border-e border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-6 lg:flex">
            <div className="space-y-2.5">
              <div className="h-3 w-16 animate-pulse rounded bg-[var(--bg-inset)]" />
              <div className="h-6 w-full animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="h-6 w-4/5 animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="h-6 w-3/4 animate-pulse rounded bg-[var(--bg-surface)]" />
            </div>
            <div className="space-y-2.5 pt-2">
              <div className="h-3 w-20 animate-pulse rounded bg-[var(--bg-inset)]" />
              <div className="h-6 w-full animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="h-6 w-5/6 animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="h-6 w-2/3 animate-pulse rounded bg-[var(--bg-surface)]" />
            </div>
          </aside>

          {/* Center Streaming Editorial Column */}
          <main className="min-w-0 px-6 py-9 sm:px-10 lg:px-12">
            <div className="mx-auto max-w-[760px] space-y-8">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      <bdi dir="ltr">{fullName}</bdi>
                    </h1>
                    <p className="mt-1.5 flex items-center gap-2 text-sm text-[var(--accent)]">
                      <span className="animate-bw-pulse-dot inline-block h-2 w-2 rounded-full bg-[var(--accent-solid)]" />
                      <span>{stageMessage}</span>
                    </p>
                  </div>
                  {liveMetadata && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      {liveMetadata.primaryLanguage && (
                        <span className="rounded-md bg-[var(--bg-inset)] px-2 py-0.5 font-medium">
                          <bdi dir="ltr">{liveMetadata.primaryLanguage}</bdi>
                        </span>
                      )}
                      <span className="tabular-nums text-[var(--text-muted)]">
                        {liveMetadata.starsCount.toLocaleString()}{" "}
                        {t.sidebar.starsUnit}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        <bdi dir="ltr">
                          {liveMetadata.latestCommitSha.slice(0, 7)}
                        </bdi>
                      </span>
                    </div>
                  )}
                </div>

                {/* Stage Indicator Bar */}
                <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {STAGE_ORDER.map((stageKey, idx) => {
                    const isDone = idx < currentStageIndex;
                    const isCurrent = idx === currentStageIndex;
                    return (
                      <div
                        key={stageKey}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          isCurrent
                            ? "border-[var(--accent-solid)] bg-[var(--bg-canvas)] text-[var(--accent)]"
                            : isDone
                              ? "border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--text-primary)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                        }`}
                      >
                        <span className="truncate">
                          <span className="font-mono tabular-nums">
                            {idx + 1}.
                          </span>{" "}
                          {t.streaming.stages[stageKey]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live Streamed Editorial Preview */}
              {partial &&
                (partial.story?.oneLiner ||
                  partial.story?.mentalModel ||
                  (partial.story?.userJourney &&
                    partial.story.userJourney.length > 0) ||
                  partial.tldr ||
                  (partial.tourSteps && partial.tourSteps.length > 0)) && (
                  <div className="animate-bw-fade-in space-y-8">
                    {(partial.story?.oneLiner ||
                      partial.story?.mentalModel ||
                      (partial.story?.userJourney &&
                        partial.story.userJourney.length > 0)) && (
                      <div className="space-y-4">
                        <p className="text-xs font-medium text-[var(--accent)]">
                          {t.streaming.overviewStreaming}
                        </p>
                        {partial.story.oneLiner && (
                          <p className="text-base leading-[1.7] text-[var(--text-primary)]">
                            {partial.story.oneLiner}
                          </p>
                        )}
                        {partial.story.mentalModel && (
                          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/65 p-5 text-sm leading-relaxed text-[var(--text-primary)]">
                            <span className="text-xs font-semibold text-[var(--accent)]">
                              {t.walkthrough.mentalModel}
                            </span>
                            <p className="mt-2">{partial.story.mentalModel}</p>
                          </div>
                        )}
                        {partial.story.userJourney &&
                          partial.story.userJourney.length > 0 && (
                            <ol className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/45 text-xs text-[var(--text-secondary)]">
                              {partial.story.userJourney.map((j, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-start gap-3 px-4 py-3"
                                >
                                  <span className="font-mono text-[var(--text-muted)] tabular-nums">
                                    {j.step ?? idx + 1}.
                                  </span>
                                  <span>
                                    <strong className="text-[var(--text-primary)]">
                                      {j.action || "..."}
                                    </strong>
                                    {j.outcome ? ` - ${j.outcome}` : ""}
                                  </span>
                                </li>
                              ))}
                            </ol>
                          )}
                      </div>
                    )}

                    {partial.tldr && (
                      <div className="border-t border-[var(--border-subtle)] pt-6">
                        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                          {t.streaming.architectureSummary}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {partial.tldr}
                        </p>
                      </div>
                    )}

                    {partial.tourSteps && partial.tourSteps.length > 0 && (
                      <div className="space-y-7">
                        {partial.tourSteps.map((step, idx) => (
                          <div
                            key={idx}
                            className="border-t border-[var(--border-subtle)] pt-6"
                          >
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
                                {String(step.stepNumber ?? idx + 1).padStart(
                                  2,
                                  "0"
                                )}
                              </span>
                              <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                                {step.title || "..."}
                              </h3>
                              {step.layer && (
                                <span className="rounded bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                                  <bdi dir="ltr">{step.layer}</bdi>
                                </span>
                              )}
                            </div>
                            {step.plainSummary && (
                              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-primary)]">
                                {step.plainSummary}
                              </p>
                            )}
                            {step.explanation && (
                              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                                {step.explanation}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
            </div>
          </main>

          {/* Right Skeleton Inspector Rail */}
          <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] flex-col border-s border-[var(--border-subtle)] bg-[var(--bg-sidebar)] lg:flex">
            <div className="grid h-11 shrink-0 grid-cols-4 border-b border-[var(--border-subtle)] px-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center justify-center">
                  <div className="h-3.5 w-12 animate-pulse rounded bg-[var(--bg-inset)]" />
                </div>
              ))}
            </div>
            <div className="flex-1 space-y-3 bg-[var(--bg-code)] p-5">
              <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="h-3 w-5/6 animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--bg-surface)]" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-[var(--bg-surface)]" />
            </div>
          </aside>
        </div>
      )}

      {/* Error State (with Inline BYOK Input if API key missing/invalid) */}
      {error && !loading && (
        <main className="mx-auto max-w-3xl px-6 py-12">
          <div
            role="alert"
            className="animate-bw-fade-up rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] p-6"
          >
            <div className="flex items-start gap-3">
              <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger-text)]" />
              <div className="flex-1 space-y-3">
                <p className="text-sm font-medium leading-relaxed text-[var(--danger-text)]">
                  {localizeApiErrorMessage(error.message, error.code, isRtl)}
                </p>

                {(error.code === "MISSING_API_KEY" ||
                  error.code === "INVALID_API_KEY") && (
                  <form
                    onSubmit={handleRetryWithKey}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <input
                      type="password"
                      dir="ltr"
                      autoComplete="off"
                      value={byokInput}
                      onChange={(e) => setByokInput(e.target.value)}
                      placeholder={t.streaming.byokPlaceholder}
                      className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                      required
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-colors hover:bg-[var(--accent-solid-hover)]"
                    >
                      {t.streaming.retry}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </main>
      )}

      {/* Completed Verified Walkthrough — Full-Viewport 3-Zone Living Docs Portal */}
      {result && (
        <WalkthroughView
          key={`${result.metadata.fullName}-${result.metadata.latestCommitSha}-${result.language}-${result.audienceMode}`}
          data={result}
          cached={cached}
          mobileNavOpen={mobileNavOpen}
          onCloseMobileNav={() => setMobileNavOpen(false)}
        />
      )}
    </div>
  );
}
