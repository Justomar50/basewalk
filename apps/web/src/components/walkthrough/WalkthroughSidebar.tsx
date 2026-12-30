"use client";

import type { AnalyzedRepositoryResult } from "@basewalk/core/schemas";
import { getUiCopy } from "@/lib/i18n";
import { isSafeGitHubUrl } from "@/lib/hooks";
import {
  CheckIcon,
  DownloadIcon,
  ExternalLinkIcon,
  HistoryIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
} from "@/components/Icons";

interface WalkthroughSidebarProps {
  data: AnalyzedRepositoryResult;
  cached: boolean;
  activeSectionId: string;
  visitedSteps: ReadonlySet<number>;
  isChatActive: boolean;
  onNavigateSection: (sectionId: string, tourStepNumber?: number) => void;
  onOpenAskCodebase: () => void;
  onOpenExportModal: () => void;
  onOpenShortcuts: () => void;
}

function formatStepNumber(n: number): string {
  return String(n).padStart(2, "0");
}

export function WalkthroughSidebar({
  data,
  cached,
  activeSectionId,
  visitedSteps,
  isChatActive,
  onNavigateSection,
  onOpenAskCodebase,
  onOpenExportModal,
  onOpenShortcuts,
}: WalkthroughSidebarProps) {
  const isRtl = data.language === "ar";
  const t = getUiCopy(data.language);
  const totalSteps = data.walkthrough.tourSteps.length;
  const visitedCount = Math.min(visitedSteps.size, totalSteps);
  const progressPct = totalSteps > 0 ? Math.round((visitedCount / totalSteps) * 100) : 0;

  const navLinkClass = (id: string) =>
    `flex w-full items-center gap-2 rounded-e-md px-3 py-1.5 text-[12.5px] transition-colors ${
      isRtl ? "text-right" : "text-left"
    } ${
      activeSectionId === id
        ? "border-s-2 border-[var(--accent-solid)] bg-[var(--bg-surface)]/80 font-medium text-[var(--text-primary)]"
        : "border-s-2 border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]/60 hover:text-[var(--text-primary)]"
    }`;

  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <nav aria-label={t.sidebar.navAria} className="space-y-6">
        {/* Group 1: Overview */}
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-medium text-[var(--text-muted)]">
            {t.sidebar.overviewGroup}
          </p>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onNavigateSection("section-intro")}
              className={navLinkClass("section-intro")}
            >
              <span className="truncate">{t.sidebar.introduction}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection("section-mental-model")}
              className={navLinkClass("section-mental-model")}
            >
              <span className="truncate">{t.sidebar.mentalModel}</span>
            </button>
            {data.walkthrough.story.userJourney.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateSection("section-journey")}
                className={navLinkClass("section-journey")}
              >
                <span className="truncate">{t.sidebar.userJourney}</span>
              </button>
            )}
            {data.walkthrough.story.glossary.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateSection("section-glossary")}
                className={navLinkClass("section-glossary")}
              >
                <span className="truncate">{t.sidebar.glossary}</span>
              </button>
            )}
          </div>
        </div>

        {/* Group 2: Guided Walk */}
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-medium text-[var(--text-muted)]">
            {t.sidebar.guidedWalkGroup}
          </p>
          <div className="space-y-0.5">
            {data.walkthrough.tourSteps.map((step) => {
              const id = `tour-step-${step.stepNumber}`;
              const isActive = activeSectionId === id;
              const isVisited = visitedSteps.has(step.stepNumber);
              return (
                <button
                  key={step.stepNumber}
                  type="button"
                  onClick={() => onNavigateSection(id, step.stepNumber)}
                  className={navLinkClass(id)}
                >
                  <span
                    className={`shrink-0 font-mono text-[11px] tabular-nums ${
                      isActive
                        ? "font-semibold text-[var(--accent)]"
                        : isVisited
                          ? "text-[var(--verified-text)]"
                          : "text-[var(--text-muted)]"
                    }`}
                  >
                    {formatStepNumber(step.stepNumber)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{step.title}</span>
                  {isVisited && !isActive && (
                    <CheckIcon className="h-3 w-3 shrink-0 text-[var(--verified-text)] opacity-75" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Group 3: Explore */}
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-medium text-[var(--text-muted)]">
            {t.sidebar.exploreGroup}
          </p>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onNavigateSection("section-history")}
              className={navLinkClass("section-history")}
            >
              <HistoryIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">{t.sidebar.gitHistory}</span>
            </button>
            <button
              type="button"
              onClick={onOpenAskCodebase}
              className={`flex w-full items-center gap-2 rounded-e-md px-3 py-1.5 text-[12.5px] transition-colors ${
                isRtl ? "text-right" : "text-left"
              } ${
                isChatActive
                  ? "border-s-2 border-[var(--accent-solid)] bg-[var(--bg-surface)]/80 font-medium text-[var(--text-primary)]"
                  : "border-s-2 border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]/60 hover:text-[var(--text-primary)]"
              }`}
            >
              <MessageSquareIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">{t.sidebar.askCodebase}</span>
            </button>
          </div>
        </div>

        {/* Group 4: Local Setup */}
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-medium text-[var(--text-muted)]">
            {t.sidebar.localSetupGroup}
          </p>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onNavigateSection("section-setup")}
              className={navLinkClass("section-setup")}
            >
              <span className="truncate">{t.sidebar.quickStart}</span>
            </button>
            {data.walkthrough.setupGuide.envVars.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateSection("section-env")}
                className={navLinkClass("section-env")}
              >
                <span className="truncate">{t.sidebar.envVariables}</span>
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Sidebar Footer: Trail Progress + Compact Telemetry + Export */}
      <div className="mt-auto space-y-3 border-t border-[var(--border-subtle)] pt-4">
        {totalSteps > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span className="tabular-nums">
                {t.sidebar.trailProgressLabel(visitedCount, totalSteps)}
              </span>
              <button
                type="button"
                onClick={onOpenShortcuts}
                className="hidden items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] lg:inline-flex"
              >
                <span>{t.sidebar.shortcutsButton}</span>
                <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-inset)] px-1 font-mono text-[10px] text-[var(--text-secondary)]">
                  ?
                </kbd>
              </button>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
              <div
                className="h-full rounded-full bg-[var(--accent-solid)] transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="space-y-1.5 font-mono text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center justify-between gap-2">
            <a
              href={isSafeGitHubUrl(data.metadata.htmlUrl) ? data.metadata.htmlUrl : "#"}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-w-0 items-center gap-1 text-[var(--text-secondary)] transition-colors hover:text-[var(--accent)]"
            >
              <bdi dir="ltr" className="truncate">
                {data.metadata.latestCommitSha.slice(0, 7)}
              </bdi>
              <ExternalLinkIcon className="h-3 w-3 shrink-0" />
            </a>
            {data.metadata.primaryLanguage && (
              <span className="truncate text-[var(--text-secondary)]">
                <bdi dir="ltr">{data.metadata.primaryLanguage}</bdi>
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 tabular-nums">
            <span>
              {data.metadata.starsCount.toLocaleString()} {t.sidebar.starsUnit}
            </span>
            <span className="inline-flex items-center gap-1 text-[var(--verified-text)]">
              <ShieldCheckIcon className="h-3 w-3 shrink-0" />
              {data.stats.verifiedCitations}/{data.stats.totalCitations}
            </span>
          </div>

          {cached && (
            <div className="pt-0.5">
              <span className="inline-flex rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-sans text-[10px] font-medium text-[var(--accent)]">
                {t.sidebar.cachedBadge}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenExportModal}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-solid)] hover:bg-[var(--bg-surface-hover)]"
        >
          <DownloadIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
          <span className="truncate">
            {isRtl ? (
              <>
                تصدير <bdi dir="ltr">ONBOARDING.md</bdi>
              </>
            ) : (
              t.sidebar.exportOnboarding
            )}
          </span>
        </button>
      </div>
    </div>
  );
}
