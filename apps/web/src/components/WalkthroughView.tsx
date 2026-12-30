"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AnalyzedRepositoryResult,
  Citation,
  StepLayer,
} from "@basewalk/core/schemas";
import { getUiCopy } from "@/lib/i18n";
import { useEscapeKey, useIsDesktop } from "@/lib/hooks";
import { CodeViewer } from "@/components/CodeViewer";
import { CodeChatPanel } from "@/components/CodeChatPanel";
import { GitHistorySection } from "@/components/GitHistorySection";
import { MermaidDiagram } from "@/components/MermaidDiagram";
import { WalkthroughSidebar } from "@/components/walkthrough/WalkthroughSidebar";
import { LocalSetupSection } from "@/components/walkthrough/LocalSetupSection";
import { ExportOnboardingModal } from "@/components/walkthrough/ExportOnboardingModal";
import { KeyboardShortcutsModal } from "@/components/walkthrough/KeyboardShortcutsModal";
import {
  RightInspectorRail,
  type InspectorTab,
} from "@/components/walkthrough/RightInspectorRail";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CodeIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  XIcon,
} from "@/components/Icons";

interface WalkthroughViewProps {
  data: AnalyzedRepositoryResult;
  cached?: boolean;
  mobileNavOpen?: boolean;
  onCloseMobileNav?: () => void;
}

const LAYER_STYLES: Record<StepLayer, { bgVar: string; textVar: string }> = {
  interface: {
    bgVar: "var(--layer-interface-bg)",
    textVar: "var(--layer-interface-text)",
  },
  logic: {
    bgVar: "var(--layer-logic-bg)",
    textVar: "var(--layer-logic-text)",
  },
  data: {
    bgVar: "var(--layer-data-bg)",
    textVar: "var(--layer-data-text)",
  },
  infrastructure: {
    bgVar: "var(--layer-infra-bg)",
    textVar: "var(--layer-infra-text)",
  },
  config: {
    bgVar: "var(--layer-config-bg)",
    textVar: "var(--layer-config-text)",
  },
};

function formatStepNumber(n: number): string {
  return String(n).padStart(2, "0");
}

export function WalkthroughView({
  data,
  cached = false,
  mobileNavOpen = false,
  onCloseMobileNav,
}: WalkthroughViewProps) {
  const isRtl = data.language === "ar";
  const isDeveloper = data.audienceMode === "developer";
  const isDesktop = useIsDesktop(1024);
  const t = getUiCopy(data.language);
  const gitRef = data.metadata.latestCommitSha || data.metadata.defaultBranch;

  const firstCitation =
    data.walkthrough.tourSteps.flatMap((step) => step.citations)[0] ?? null;

  const [activeSectionId, setActiveSectionId] =
    useState<string>("section-intro");
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(
    firstCitation
  );
  const [flashedStepNumber, setFlashedStepNumber] = useState<number | null>(
    null
  );
  const [rightTab, setRightTab] = useState<InspectorTab>("code");
  const [fileTree, setFileTree] = useState<string[]>(
    () => data.fileTree ?? []
  );
  const [fileTreeLoading, setFileTreeLoading] = useState(false);
  const [fileTreeLoadedOnce, setFileTreeLoadedOnce] = useState(
    () => (data.fileTree?.length ?? 0) > 0
  );
  const [fileFilter, setFileFilter] = useState("");
  const [loadingFilePath, setLoadingFilePath] = useState<string | null>(null);
  const [fileLoadError, setFileLoadError] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [visitedSteps, setVisitedSteps] = useState<Set<number>>(() => {
    const firstStep = data.walkthrough.tourSteps[0]?.stepNumber;
    return firstStep !== undefined ? new Set([firstStep]) : new Set();
  });

  const fileFilterInputRef = useRef<HTMLInputElement | null>(null);

  const [expandedSteps, setExpandedSteps] = useState<Record<number, boolean>>(
    () => {
      const initial: Record<number, boolean> = {};
      if (isDeveloper) {
        for (const step of data.walkthrough.tourSteps) {
          initial[step.stepNumber] = true;
        }
      }
      return initial;
    }
  );

  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sectionIds = useMemo(() => {
    const ids = ["section-intro", "section-mental-model"];
    if (data.walkthrough.story.userJourney.length > 0) {
      ids.push("section-journey");
    }
    if (data.walkthrough.story.glossary.length > 0) {
      ids.push("section-glossary");
    }
    for (const step of data.walkthrough.tourSteps) {
      ids.push(`tour-step-${step.stepNumber}`);
    }
    ids.push("section-history");
    ids.push("section-setup");
    if (data.walkthrough.setupGuide.envVars.length > 0) {
      ids.push("section-env");
    }
    return ids;
  }, [data]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const loadFileTreeIfNeeded = useCallback(async () => {
    if (fileTreeLoadedOnce || fileTreeLoading) return;
    setFileTreeLoading(true);
    setFileLoadError(null);
    try {
      const res = await fetch("/api/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoUrl: data.metadata.fullName,
          commitSha: gitRef,
          listOnly: true,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { fileTree?: string[] };
        setFileTree(Array.isArray(json.fileTree) ? json.fileTree : []);
        setFileTreeLoadedOnce(true);
      } else {
        const errJson = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setFileLoadError(errJson?.error ?? t.inspector.failedFileTree);
      }
    } catch {
      setFileLoadError(t.inspector.failedFileTree);
    } finally {
      setFileTreeLoading(false);
    }
  }, [
    data.metadata.fullName,
    fileTreeLoadedOnce,
    fileTreeLoading,
    gitRef,
    t.inspector.failedFileTree,
  ]);

  useEffect(() => {
    if (rightTab === "files" || rightTab === "graph") {
      void loadFileTreeIfNeeded();
    }
  }, [rightTab, loadFileTreeIfNeeded]);

  const handleOpenRepoFile = useCallback(
    async (filePath: string) => {
      setLoadingFilePath(filePath);
      setFileLoadError(null);
      try {
        const res = await fetch("/api/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repoUrl: data.metadata.fullName,
            commitSha: gitRef,
            filePath,
          }),
        });
        const payload = (await res.json().catch(() => null)) as {
          citation?: Citation;
          error?: string;
        } | null;

        if (!res.ok || !payload?.citation) {
          setFileLoadError(payload?.error ?? t.inspector.failedFileLoad);
          return;
        }

        setSelectedCitation(payload.citation);
        if (!isDesktop) {
          setMobileSheetOpen(true);
        } else {
          setRightTab("code");
        }
      } catch {
        setFileLoadError(t.inspector.failedFileLoad);
      } finally {
        setLoadingFilePath(null);
      }
    },
    [data.metadata.fullName, gitRef, isDesktop, t.inspector.failedFileLoad]
  );

  const effectiveFilePaths = useMemo(() => {
    if (fileTree.length > 0) return fileTree;
    const cited = new Set<string>();
    for (const step of data.walkthrough.tourSteps) {
      for (const c of step.citations) {
        if (c.verified && c.filePath) cited.add(c.filePath);
      }
    }
    return Array.from(cited);
  }, [fileTree, data.walkthrough.tourSteps]);

  const filteredFileTree = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return fileTree;
    return fileTree.filter((p) => p.toLowerCase().includes(q));
  }, [fileFilter, fileTree]);

  // Scroll-spy for Left Sticky Docs Sidebar
  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
      return;
    }

    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top
          );

        if (visible[0]?.target.id) {
          const nextId = visible[0].target.id;
          setActiveSectionId(nextId);
          if (nextId.startsWith("tour-step-")) {
            const stepNum = Number(nextId.slice("tour-step-".length));
            if (Number.isFinite(stepNum)) {
              setVisitedSteps((prev) =>
                prev.has(stepNum) ? prev : new Set(prev).add(stepNum)
              );
            }
          }
        }
      },
      {
        rootMargin: "-72px 0px -65% 0px",
        threshold: 0,
      }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sectionIds]);

  const closeOverlays = useCallback(() => {
    setMobileSheetOpen(false);
    setMobileChatOpen(false);
    onCloseMobileNav?.();
  }, [onCloseMobileNav]);

  useEscapeKey(mobileSheetOpen || mobileChatOpen || mobileNavOpen, closeOverlays);

  const triggerStepFlash = useCallback((stepNumber: number) => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    setFlashedStepNumber(null);
    requestAnimationFrame(() => {
      setFlashedStepNumber(stepNumber);
      flashTimerRef.current = setTimeout(() => {
        setFlashedStepNumber(null);
      }, 850);
    });
  }, []);

  const navigateToSection = useCallback(
    (sectionId: string, tourStepNumber?: number) => {
      setActiveSectionId(sectionId);
      onCloseMobileNav?.();

      if (tourStepNumber !== undefined) {
        setVisitedSteps((prev) =>
          prev.has(tourStepNumber) ? prev : new Set(prev).add(tourStepNumber)
        );
        const targetStep = data.walkthrough.tourSteps.find(
          (s) => s.stepNumber === tourStepNumber
        );
        if (targetStep?.citations[0]) {
          setSelectedCitation(targetStep.citations[0]);
        }
        triggerStepFlash(tourStepNumber);
      }

      requestAnimationFrame(() => {
        const el = document.getElementById(sectionId);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    },
    [data.walkthrough.tourSteps, onCloseMobileNav, triggerStepFlash]
  );

  // Power-user keyboard shortcuts (J/K chapter nav, 1-4 inspector tabs, / file search, ? shortcuts)
  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return true;
      }
      return Boolean(el.isContentEditable);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (shortcutsOpen || exportModalOpen || mobileNavOpen || mobileSheetOpen || mobileChatOpen) {
        return;
      }

      if (e.key === "/") {
        if (!isDesktop) return;
        e.preventDefault();
        setRightTab("files");
        requestAnimationFrame(() => {
          fileFilterInputRef.current?.focus();
        });
        return;
      }

      if (isDesktop && (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4")) {
        const tabMap: Record<string, InspectorTab> = {
          "1": "code",
          "2": "files",
          "3": "graph",
          "4": "chat",
        };
        const nextTab = tabMap[e.key];
        if (nextTab) {
          e.preventDefault();
          setRightTab(nextTab);
        }
        return;
      }

      if (e.key === "j" || e.key === "J" || e.key === "k" || e.key === "K") {
        const steps = data.walkthrough.tourSteps;
        if (steps.length === 0) return;
        e.preventDefault();

        const currentIdx = activeSectionId.startsWith("tour-step-")
          ? steps.findIndex(
              (s) => `tour-step-${s.stepNumber}` === activeSectionId
            )
          : -1;

        const isNext = e.key === "j" || e.key === "J";
        const targetIdx = isNext
          ? currentIdx < 0
            ? 0
            : Math.min(steps.length - 1, currentIdx + 1)
          : currentIdx <= 0
            ? 0
            : currentIdx - 1;

        const targetStep = steps[targetIdx];
        if (targetStep) {
          navigateToSection(
            `tour-step-${targetStep.stepNumber}`,
            targetStep.stepNumber
          );
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeSectionId,
    data.walkthrough.tourSteps,
    exportModalOpen,
    isDesktop,
    mobileChatOpen,
    mobileNavOpen,
    mobileSheetOpen,
    navigateToSection,
    shortcutsOpen,
  ]);

  function toggleStepExplanation(stepNumber: number) {
    setExpandedSteps((prev) => ({
      ...prev,
      [stepNumber]: !prev[stepNumber],
    }));
  }

  function handleSelectCitation(citation: Citation, stepNumber: number) {
    setSelectedCitation(citation);
    setActiveSectionId(`tour-step-${stepNumber}`);

    if (!isDesktop) {
      setMobileSheetOpen(true);
    } else {
      setRightTab("code");
    }
  }

  function handleSelectChatCitation(citation: Citation) {
    setSelectedCitation(citation);
    if (!isDesktop) {
      setMobileChatOpen(false);
      setMobileSheetOpen(true);
    } else {
      setRightTab("code");
    }
  }

  function handleOpenAskCodebase() {
    onCloseMobileNav?.();
    if (!isDesktop) {
      setMobileChatOpen(true);
    } else {
      setRightTab("chat");
    }
  }

  function handleOpenExportModal() {
    onCloseMobileNav?.();
    setExportModalOpen(true);
  }

  const audienceTag = t.audience.guideLabels[data.audienceMode];
  const citationKey = `${selectedCitation?.filePath ?? "none"}-${selectedCitation?.startLine ?? 0}`;

  return (
    <>
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)_390px] xl:grid-cols-[248px_minmax(0,1fr)_440px]">
        {/* ZONE 1: LEFT STICKY DOCS SIDEBAR (Desktop) */}
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] flex-col overflow-y-auto border-e border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 py-6 lg:flex">
          <WalkthroughSidebar
            data={data}
            cached={cached}
            activeSectionId={activeSectionId}
            visitedSteps={visitedSteps}
            isChatActive={rightTab === "chat"}
            onNavigateSection={navigateToSection}
            onOpenAskCodebase={handleOpenAskCodebase}
            onOpenExportModal={handleOpenExportModal}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        </aside>

        {/* ZONE 2: CENTER EDITORIAL DOCUMENTATION COLUMN */}
        <main className="min-w-0 px-6 py-9 sm:px-10 lg:px-12">
          <div className="mx-auto max-w-[760px] space-y-11">
            {/* Document Header (#section-intro) */}
            <section id="section-intro" className="scroll-mt-20 space-y-3.5">
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="font-display text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-[2.25rem]">
                  <bdi dir="ltr">{data.metadata.repo}</bdi>
                </h1>
                <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent)]">
                  {audienceTag}
                </span>
              </div>
              <p className="max-w-[65ch] text-base leading-[1.7] text-[var(--text-secondary)] sm:text-[17px]">
                {data.walkthrough.story.oneLiner}
              </p>
            </section>

            {/* Problem Solved & Audience */}
            <section className="grid grid-cols-1 gap-8 border-t border-[var(--border-subtle)] pt-8 md:grid-cols-2">
              <div>
                <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                  {t.walkthrough.problemSolved}
                </h2>
                <p className="mt-2.5 text-[14.5px] leading-[1.75] text-[var(--text-secondary)]">
                  {data.walkthrough.story.problemSolved}
                </p>
              </div>

              <div>
                <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                  {t.walkthrough.whoUsesIt}
                </h2>
                {data.walkthrough.story.whoUsesIt.length > 0 ? (
                  <ul className="mt-2.5 space-y-2 text-[14.5px] leading-[1.7] text-[var(--text-secondary)]">
                    {data.walkthrough.story.whoUsesIt.map((persona, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--border-strong)]" />
                        <span>{persona}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2.5 text-sm text-[var(--text-muted)]">
                    {t.walkthrough.whoUsesItFallback}
                  </p>
                )}
              </div>
            </section>

            {/* Mental Model Callout (#section-mental-model) */}
            <section
              id="section-mental-model"
              className="scroll-mt-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/65 p-5 sm:p-6"
            >
              <h2 className="text-xs font-semibold text-[var(--accent)]">
                {t.walkthrough.mentalModel}
              </h2>
              <p className="mt-2.5 max-w-[65ch] text-[15.5px] leading-[1.75] text-[var(--text-primary)]">
                {data.walkthrough.story.mentalModel}
              </p>
            </section>

            {/* User Journey (#section-journey) */}
            {data.walkthrough.story.userJourney.length > 0 && (
              <section
                id="section-journey"
                className="scroll-mt-20 space-y-3.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    {t.walkthrough.userJourney}
                  </h2>
                  <span className="text-xs text-[var(--text-muted)]">
                    {t.walkthrough.userJourneyHint}
                  </span>
                </div>

                <ol className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/45">
                  {data.walkthrough.story.userJourney.map((item) => {
                    const linkedStep = item.linkedTourStep;
                    const clickable = linkedStep !== undefined;

                    return (
                      <li key={item.step}>
                        <button
                          type="button"
                          disabled={!clickable}
                          onClick={() => {
                            if (linkedStep !== undefined) {
                              navigateToSection(
                                `tour-step-${linkedStep}`,
                                linkedStep
                              );
                            }
                          }}
                          className={`group flex w-full items-start gap-4 px-5 py-4 transition-colors ${
                            isRtl ? "text-right" : "text-left"
                          } ${
                            clickable
                              ? "cursor-pointer hover:bg-[var(--bg-surface-hover)]/75"
                              : "cursor-default"
                          }`}
                        >
                          <span className="mt-0.5 shrink-0 font-mono text-xs font-medium text-[var(--text-muted)] tabular-nums">
                            {item.step}.
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium leading-snug text-[var(--text-primary)]">
                              {item.action}
                            </p>
                            <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                              {item.outcome}
                            </p>
                          </div>
                          {linkedStep !== undefined && (
                            <ArrowRightIcon
                              className={`mt-1 h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-hover:text-[var(--accent)] ${
                                isRtl
                                  ? "rotate-180 group-hover:-translate-x-0.5"
                                  : "group-hover:translate-x-0.5"
                              }`}
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {/* Glossary (#section-glossary) */}
            {data.walkthrough.story.glossary.length > 0 && (
              <section
                id="section-glossary"
                className="scroll-mt-20 space-y-3.5"
              >
                <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  {t.walkthrough.glossary}
                </h2>
                <dl className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                  {data.walkthrough.story.glossary.map((entry, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-1.5 py-3.5 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-6"
                    >
                      <dt className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                        {entry.term}
                      </dt>
                      <dd className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                        {entry.plainMeaning}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {/* Mobile Inline Architecture Graph (< lg) */}
            {data.walkthrough.architectureMermaid && (
              <div className="lg:hidden">
                <MermaidDiagram
                  code={data.walkthrough.architectureMermaid}
                  isRtl={isRtl}
                  filePaths={effectiveFilePaths}
                  onSelectFile={(path) => void handleOpenRepoFile(path)}
                />
              </div>
            )}

            {/* Numbered Walkthrough Chapters */}
            <div className="space-y-10">
              {data.walkthrough.tldr && (
                <div className="border-t border-[var(--border-subtle)] pt-9">
                  <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    {t.walkthrough.architectureSummary}
                  </h2>
                  <p className="mt-2.5 max-w-[66ch] text-[15px] leading-[1.75] text-[var(--text-secondary)]">
                    {data.walkthrough.tldr}
                  </p>
                </div>
              )}

              {/* Cartographic Trail: Guided Walk Chapters */}
              <div className="relative space-y-10 border-s border-[var(--border-subtle)] ps-6 sm:ps-7">
                {data.walkthrough.tourSteps.map((step) => {
                  const isExpanded = Boolean(expandedSteps[step.stepNumber]);
                  const isFlashed = flashedStepNumber === step.stepNumber;
                  const isActiveStep =
                    activeSectionId === `tour-step-${step.stepNumber}`;
                  const isVisitedStep = visitedSteps.has(step.stepNumber);
                  const layerStyle = LAYER_STYLES[step.layer];
                  const layerLabel = t.walkthrough.layers[step.layer];

                  return (
                    <article
                      id={`tour-step-${step.stepNumber}`}
                      key={step.stepNumber}
                      className="relative scroll-mt-20 border-t border-[var(--border-subtle)] pt-8 first:border-t-0 first:pt-0"
                    >
                      {/* Anchored Cartographic Trail Node */}
                      <span
                        aria-hidden="true"
                        className={`absolute -start-[30px] sm:-start-[34px] top-9 first:top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[var(--bg-canvas)] transition-colors ${
                          isActiveStep
                            ? "bg-[var(--accent-solid)]"
                            : isVisitedStep
                              ? "bg-[var(--verified-text)]"
                              : "border border-[var(--border-strong)] bg-[var(--bg-canvas)]"
                        }`}
                      />

                      <div
                        className={`rounded-xl transition-shadow ${
                          isFlashed ? "animate-bw-flash -m-4 p-4" : ""
                        }`}
                      >
                        {/* Heading Row */}
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                            {formatStepNumber(step.stepNumber)}
                          </span>
                          <h2 className="font-display text-xl font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                            {step.title}
                          </h2>
                          <span
                            className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                            style={{
                              backgroundColor: layerStyle.bgVar,
                              color: layerStyle.textVar,
                            }}
                          >
                            {layerLabel}
                          </span>
                        </div>

                        {/* Inline Clickable Verified File Badges */}
                        {step.citations.length > 0 && (
                          <div dir="ltr" className="mt-3.5 flex flex-wrap gap-2">
                            {step.citations.map((citation, idx) => {
                              const isSelected =
                                selectedCitation?.filePath ===
                                  citation.filePath &&
                                selectedCitation?.startLine ===
                                  citation.startLine;

                              return (
                                <button
                                  key={`${citation.filePath}-${citation.startLine}-${idx}`}
                                  type="button"
                                  onClick={() =>
                                    handleSelectCitation(
                                      citation,
                                      step.stepNumber
                                    )
                                  }
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11.5px] transition-colors ${
                                    isSelected
                                      ? "border-[var(--accent-solid)] bg-[var(--accent-soft)] text-[var(--text-primary)]"
                                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                                  }`}
                                >
                                  <CodeIcon
                                    className={`h-3 w-3 shrink-0 ${
                                      isSelected
                                        ? "text-[var(--accent)]"
                                        : "opacity-70"
                                    }`}
                                  />
                                  <span>
                                    {citation.filePath} #L{citation.startLine}-L
                                    {citation.endLine}
                                  </span>
                                  {citation.verified && (
                                    <ShieldCheckIcon className="h-3 w-3 shrink-0 text-[var(--verified-text)]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Primary Reading Prose */}
                        <p className="mt-4 max-w-[66ch] text-[15.5px] leading-[1.75] text-[var(--text-primary)]">
                          {step.plainSummary}
                        </p>

                        {/* Collapsible Technical Deep Dive */}
                        <div className="mt-4">
                          <button
                            type="button"
                            onClick={() =>
                              toggleStepExplanation(step.stepNumber)
                            }
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
                          >
                            <ChevronDownIcon
                              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                            />
                            <span>
                              {isExpanded
                                ? t.walkthrough.hideDeepDive
                                : t.walkthrough.showDeepDive}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="animate-bw-fade-in mt-3.5 space-y-3 border-s border-[var(--border-strong)] ps-4 text-sm leading-[1.75] text-[var(--text-secondary)]">
                              <p className="max-w-[64ch]">{step.explanation}</p>
                              <p className="max-w-[64ch] text-[13px] text-[var(--text-secondary)]">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {t.walkthrough.whyItMatters}
                                </span>
                                {step.whyItMatters}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Subtle Handoff Connector */}
                        {step.handoff && (
                          <div className="mt-4 flex items-start gap-2 text-xs text-[var(--text-muted)]">
                            <ArrowRightIcon
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)] ${
                                isRtl ? "rotate-180" : ""
                              }`}
                            />
                            <p>
                              <span className="font-medium text-[var(--text-secondary)]">
                                {t.walkthrough.nextStep}
                              </span>
                              {step.handoff}
                            </p>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Git History Storyteller Section (#section-history) */}
            <GitHistorySection
              repoFullName={data.metadata.fullName}
              language={data.language}
              audienceMode={data.audienceMode}
            />

            {/* Local Setup Section (#section-setup & #section-env) */}
            <LocalSetupSection
              setupGuide={data.walkthrough.setupGuide}
              language={data.language}
            />
          </div>
        </main>

        {/* ZONE 3: RIGHT STICKY INTERACTIVE CONTEXT RAIL (Desktop) */}
        <RightInspectorRail
          rightTab={rightTab}
          onChangeTab={setRightTab}
          selectedCitation={selectedCitation}
          citationKey={citationKey}
          repoHtmlUrl={data.metadata.htmlUrl}
          repoFullName={data.metadata.fullName}
          gitRef={gitRef}
          language={data.language}
          audienceMode={data.audienceMode}
          architectureMermaid={data.walkthrough.architectureMermaid}
          effectiveFilePaths={effectiveFilePaths}
          filteredFileTree={filteredFileTree}
          fileFilter={fileFilter}
          onChangeFileFilter={setFileFilter}
          fileTreeLoading={fileTreeLoading}
          loadingFilePath={loadingFilePath}
          fileLoadError={fileLoadError}
          onOpenRepoFile={(path) => void handleOpenRepoFile(path)}
          onSelectChatCitation={handleSelectChatCitation}
          mountChat={isDesktop}
          fileFilterInputRef={fileFilterInputRef}
        />
      </div>

      {/* Mobile Slide-Over Docs Sidebar Drawer (< lg) */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => onCloseMobileNav?.()}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t.sidebar.navAria}
            onClick={(e) => e.stopPropagation()}
            className="animate-bw-fade-in flex h-full w-72 max-w-[82vw] flex-col border-e border-[var(--border-strong)] bg-[var(--bg-sidebar)] px-4 py-4"
            style={{ boxShadow: "var(--shadow-modal)" }}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                <bdi dir="ltr">{data.metadata.repo}</bdi>
              </span>
              <button
                type="button"
                onClick={() => onCloseMobileNav?.()}
                aria-label={t.sidebar.closeNavAria}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <WalkthroughSidebar
                data={data}
                cached={cached}
                activeSectionId={activeSectionId}
                visitedSteps={visitedSteps}
                isChatActive={rightTab === "chat"}
                onNavigateSection={navigateToSection}
                onOpenAskCodebase={handleOpenAskCodebase}
                onOpenExportModal={handleOpenExportModal}
                onOpenShortcuts={() => {
                  onCloseMobileNav?.();
                  setShortcutsOpen(true);
                }}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Floating Ask Codebase Trigger (< lg) — RTL-safe logical end-5 */}
      {!mobileChatOpen &&
        !mobileSheetOpen &&
        !mobileNavOpen &&
        !exportModalOpen && (
          <button
            type="button"
            onClick={() => setMobileChatOpen(true)}
            className="fixed end-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full bg-[var(--accent-solid)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-solid-text)] transition-colors hover:bg-[var(--accent-solid-hover)] lg:hidden"
            style={{ boxShadow: "var(--shadow-modal)" }}
          >
            <MessageSquareIcon className="h-4 w-4 shrink-0" />
            <span>{t.sidebar.askCodebase}</span>
          </button>
        )}

      {/* Mobile Bottom-Sheet Grounded Code Chat (< lg) */}
      {!isDesktop && (
        <div
          className={`fixed inset-0 z-50 items-end bg-black/55 backdrop-blur-[1px] lg:hidden ${
            mobileChatOpen ? "flex" : "hidden"
          }`}
          aria-hidden={!mobileChatOpen}
          onClick={() => setMobileChatOpen(false)}
        >
          <div
            role="dialog"
            aria-modal={mobileChatOpen}
            aria-label={t.sidebar.askCodebase}
            onClick={(e) => e.stopPropagation()}
            className="animate-bw-fade-up flex h-[82vh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-sidebar)]"
            style={{ boxShadow: "var(--shadow-modal)" }}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <MessageSquareIcon className="h-4 w-4 text-[var(--accent)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {t.sidebar.askCodebase}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileChatOpen(false)}
                aria-label={t.inspector.closeChatAria}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <CodeChatPanel
                repoFullName={data.metadata.fullName}
                commitSha={gitRef}
                language={data.language}
                audienceMode={data.audienceMode}
                onSelectCitation={handleSelectChatCitation}
              />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom-Sheet Code Inspector (< lg) */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/55 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.inspector.codeInspectorAria}
            onClick={(e) => e.stopPropagation()}
            className="animate-bw-fade-up w-full rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 pb-5"
            style={{ boxShadow: "var(--shadow-modal)" }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)]" />
            <CodeViewer
              citation={selectedCitation}
              repoHtmlUrl={data.metadata.htmlUrl}
              gitRef={gitRef}
              isRtl={isRtl}
              onClose={() => setMobileSheetOpen(false)}
              maxHeightClass="max-h-[65vh]"
            />
          </div>
        </div>
      )}

      {/* Export ONBOARDING.md Modal */}
      <ExportOnboardingModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        owner={data.metadata.owner}
        repo={data.metadata.repo}
        fullName={data.metadata.fullName}
        onboardingMarkdown={data.onboardingMarkdown}
        language={data.language}
      />

      {/* Keyboard Shortcuts Modal (?) */}
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        language={data.language}
      />
    </>
  );
}
