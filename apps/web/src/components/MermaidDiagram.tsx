"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sanitizeMermaidCode } from "@basewalk/core/schemas";
import { getUiCopy } from "@/lib/i18n";
import { useCopyFeedback, useEscapeKey } from "@/lib/hooks";
import { useTheme, type Theme } from "@/components/ThemeProvider";
import {
  CheckIcon,
  CopyIcon,
  MaximizeIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "@/components/Icons";

let renderCounter = 0;

interface MermaidDiagramProps {
  code: string;
  isRtl?: boolean;
  compact?: boolean;
  fillHeight?: boolean;
  filePaths?: string[];
  onSelectFile?: (filePath: string) => void;
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function extractNodeLabel(nodeEl: Element): string {
  const labelRoot = nodeEl.querySelector(".nodeLabel") ?? nodeEl;
  const clone = labelRoot.cloneNode(true) as Element;
  clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  clone.querySelectorAll("p, div, tspan, text, li").forEach((el) => {
    el.append(" ");
  });
  return (clone.textContent ?? "")
    .replace(/[`'"]/g, " ")
    .replace(/#L\d+(?:-L?\d+)?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchNodeLabelToFile(
  rawLabel: string,
  filePaths: string[]
): string | null {
  if (!filePaths.length) return null;
  const cleaned = rawLabel.trim();
  if (!cleaned) return null;

  // 1. Direct path or path-like token inside label
  const pathCandidates = cleaned.match(/[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)+/g);
  if (pathCandidates) {
    for (const candidate of pathCandidates) {
      const lower = candidate.toLowerCase();
      const exact = filePaths.find(
        (p) => p.toLowerCase() === lower || p.toLowerCase().endsWith(`/${lower}`)
      );
      if (exact) return exact;
    }
  }

  // 2. Exact filename match inside label
  const fileCandidates = cleaned.match(/[a-zA-Z0-9_.-]+\.[a-zA-Z0-9]{1,8}/g);
  if (fileCandidates) {
    for (const candidate of fileCandidates) {
      const lower = candidate.toLowerCase();
      const matched = filePaths.find((p) => {
        const base = p.split("/").pop()?.toLowerCase();
        return base === lower;
      });
      if (matched) return matched;
    }
  }

  // 3. Normalized stem match when unique
  const normLabel = normalizeToken(cleaned);
  if (normLabel.length >= 4) {
    const stemMatches = filePaths.filter((p) => {
      const base = p.split("/").pop() ?? p;
      const dot = base.lastIndexOf(".");
      const stem = dot > 0 ? base.slice(0, dot) : base;
      const normStem = normalizeToken(stem);
      return (
        normStem.length >= 4 &&
        (normStem === normLabel ||
          normLabel.includes(normStem) ||
          normStem.includes(normLabel))
      );
    });
    if (stemMatches.length === 1) {
      return stemMatches[0] ?? null;
    }
  }

  return null;
}

const MERMAID_FONT_FAMILY =
  '"Plus Jakarta Sans", "IBM Plex Sans Arabic", ui-sans-serif, system-ui, sans-serif';

function getMermaidThemeVariables(theme: Theme): Record<string, string> {
  if (theme === "dark") {
    return {
      darkMode: "true",
      background: "#08090B",
      primaryColor: "#15181F",
      primaryTextColor: "#F4F3EF",
      primaryBorderColor: "#DF7627",
      secondaryColor: "#15181F",
      secondaryTextColor: "#F4F3EF",
      secondaryBorderColor: "#343946",
      tertiaryColor: "#0B0C0E",
      tertiaryTextColor: "#B7BAC4",
      tertiaryBorderColor: "#252933",
      lineColor: "#DF7627",
      textColor: "#F4F3EF",
      mainBkg: "#15181F",
      nodeBorder: "#DF7627",
      clusterBkg: "#101216",
      clusterBorder: "#252933",
      titleColor: "#F4F3EF",
      edgeLabelBackground: "#15181F",
      fontFamily: MERMAID_FONT_FAMILY,
      fontSize: "13px",
    };
  }

  return {
    darkMode: "false",
    background: "#F4F2EC",
    primaryColor: "#FFFFFF",
    primaryTextColor: "#131417",
    primaryBorderColor: "#B85A14",
    secondaryColor: "#FAF9F6",
    secondaryTextColor: "#131417",
    secondaryBorderColor: "#C9C5B9",
    tertiaryColor: "#ECEAE3",
    tertiaryTextColor: "#41454E",
    tertiaryBorderColor: "#DDDAD1",
    lineColor: "#B85A14",
    textColor: "#131417",
    mainBkg: "#FFFFFF",
    nodeBorder: "#B85A14",
    clusterBkg: "#FAF9F6",
    clusterBorder: "#C9C5B9",
    titleColor: "#131417",
    edgeLabelBackground: "#FAF9F6",
    fontFamily: MERMAID_FONT_FAMILY,
    fontSize: "13px",
  };
}

export function MermaidDiagram({
  code,
  isRtl = false,
  compact = false,
  fillHeight = false,
  filePaths,
  onSelectFile,
}: MermaidDiagramProps) {
  const { theme } = useTheme();
  const t = getUiCopy(isRtl ? "ar" : "en");
  const { copied, copy } = useCopyFeedback(1800);
  const [svg, setSvg] = useState<string | null>(null);
  const [renderError, setRenderError] = useState(false);
  const [viewMode, setViewMode] = useState<"diagram" | "source">("diagram");
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState<number>(1);
  const inlineSvgRef = useRef<HTMLDivElement | null>(null);
  const modalSvgRef = useRef<HTMLDivElement | null>(null);

  const sanitized = sanitizeMermaidCode(code);

  const closeExpanded = useCallback(() => setExpanded(false), []);
  useEscapeKey(expanded, closeExpanded);

  useEffect(() => {
    let cancelled = false;

    async function renderDiagram() {
      setRenderError(false);

      if (!sanitized) {
        setSvg(null);
        setRenderError(true);
        return;
      }

      const safeId = `basewalk-mermaid-${++renderCounter}`;

      try {
        const mermaidModule = await import("mermaid");
        const mermaid = mermaidModule.default;

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          themeVariables: getMermaidThemeVariables(theme),
        });

        const { svg: renderedSvg } = await mermaid.render(safeId, sanitized);

        if (!cancelled) {
          setSvg(renderedSvg);
        }
      } catch {
        if (typeof document !== "undefined") {
          document.getElementById(`d${safeId}`)?.remove();
        }
        if (!cancelled) {
          setSvg(null);
          setRenderError(true);
        }
      }
    }

    void renderDiagram();

    return () => {
      cancelled = true;
    };
  }, [sanitized, theme]);

  function zoomOut() {
    setZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100));
  }

  function zoomIn() {
    setZoom((z) => Math.min(2, Math.round((z + 0.25) * 100) / 100));
  }

  useEffect(() => {
    if (!svg || !filePaths || filePaths.length === 0 || !onSelectFile) return;

    const annotateContainer = (container: HTMLDivElement | null) => {
      if (!container) return;
      const nodes = container.querySelectorAll(".node, .rough-node");
      nodes.forEach((nodeEl) => {
        const label = extractNodeLabel(nodeEl);
        const matched = matchNodeLabelToFile(label, filePaths);
        if (matched) {
          nodeEl.setAttribute("data-file-path", matched);
          nodeEl.setAttribute("role", "button");
          nodeEl.setAttribute("tabindex", "0");
          nodeEl.setAttribute("aria-label", `Open ${matched}`);
          (nodeEl as HTMLElement).style.cursor = "pointer";
          if (!nodeEl.querySelector("title")) {
            const titleEl = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "title"
            );
            titleEl.textContent = matched;
            nodeEl.prepend(titleEl);
          }
        } else {
          nodeEl.removeAttribute("data-file-path");
          nodeEl.removeAttribute("role");
          nodeEl.removeAttribute("tabindex");
          (nodeEl as HTMLElement).style.cursor = "";
        }
      });
    };

    annotateContainer(inlineSvgRef.current);
    if (expanded) {
      annotateContainer(modalSvgRef.current);
    }
  }, [svg, filePaths, onSelectFile, expanded]);

  function handleNodeActivate(target: EventTarget | null, fromModal = false) {
    if (!onSelectFile || !filePaths || filePaths.length === 0) return;
    const el = target as Element | null;
    const nodeEl = el?.closest?.(".node, .rough-node");
    if (!nodeEl) return;

    const boundPath = nodeEl.getAttribute("data-file-path");
    const matched =
      boundPath ?? matchNodeLabelToFile(extractNodeLabel(nodeEl), filePaths);
    if (matched) {
      if (fromModal) setExpanded(false);
      onSelectFile(matched);
    }
  }

  function handleDiagramClick(
    e: React.MouseEvent<HTMLDivElement>,
    fromModal = false
  ) {
    handleNodeActivate(e.target, fromModal);
  }

  function handleDiagramKeyDown(
    e: React.KeyboardEvent<HTMLDivElement>,
    fromModal = false
  ) {
    if (e.key === "Enter" || e.key === " ") {
      const el = e.target as Element | null;
      if (el?.closest?.(".node, .rough-node")) {
        e.preventDefault();
        handleNodeActivate(e.target, fromModal);
      }
    }
  }

  const flushRail = compact && fillHeight;
  const interactiveNodes = Boolean(
    onSelectFile && filePaths && filePaths.length > 0
  );

  return (
    <>
      <div
        className={
          flushRail
            ? "flex h-full min-h-0 flex-1 flex-col bg-[var(--bg-code)]"
            : compact
              ? "p-4"
              : "overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)]"
        }
      >
        {/* Toolbar */}
        <div
          dir={isRtl ? "rtl" : "ltr"}
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 py-2"
        >
          <div className="flex items-center gap-2">
            {!renderError ? (
              <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setViewMode("diagram")}
                  className={`rounded px-2 py-0.5 font-medium transition-colors ${
                    viewMode === "diagram"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {t.mermaid.diagramTab}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("source")}
                  className={`rounded px-2 py-0.5 font-medium transition-colors ${
                    viewMode === "source"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {t.mermaid.sourceTab}
                </button>
              </div>
            ) : (
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t.mermaid.fallbackTitle}
              </span>
            )}
          </div>

          <div dir="ltr" className="flex items-center gap-1">
            {viewMode === "diagram" && !renderError && svg && (
              <div className="flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
                <button
                  type="button"
                  onClick={zoomOut}
                  disabled={zoom <= 0.75}
                  aria-label={t.mermaid.zoomOut}
                  title={t.mermaid.zoomOut}
                  className="inline-flex h-6 w-6 items-center justify-center text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-35"
                >
                  <ZoomOutIcon className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  title={t.mermaid.resetZoom}
                  className="px-1.5 font-mono text-[10.5px] text-[var(--text-secondary)] tabular-nums hover:text-[var(--text-primary)]"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={zoomIn}
                  disabled={zoom >= 2}
                  aria-label={t.mermaid.zoomIn}
                  title={t.mermaid.zoomIn}
                  className="inline-flex h-6 w-6 items-center justify-center text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-35"
                >
                  <ZoomInIcon className="h-3 w-3" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void copy(sanitized)}
              aria-label={t.mermaid.copySource}
              title={copied ? t.mermaid.copied : t.mermaid.copySource}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              {copied ? (
                <CheckIcon className="h-3.5 w-3.5 text-[var(--verified-text)]" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5" />
              )}
            </button>

            {viewMode === "diagram" && !renderError && svg && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label={t.mermaid.expandFullscreen}
                title={t.mermaid.expandFullscreen}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <MaximizeIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Diagram / Source Viewport */}
        {viewMode === "diagram" && !renderError ? (
          <div
            dir="ltr"
            className={
              flushRail
                ? "bg-dot-grid min-h-0 flex-1 overflow-auto p-5"
                : `bg-dot-grid overflow-auto ${compact ? "max-h-[280px] p-4" : "p-6"}`
            }
          >
            {svg ? (
              <div className="flex min-h-full items-center justify-center">
                <div
                  ref={inlineSvgRef}
                  onClick={(e) => handleDiagramClick(e, false)}
                  onKeyDown={(e) => handleDiagramKeyDown(e, false)}
                  style={{ width: `${Math.round(zoom * 100)}%` }}
                  className="mx-auto flex justify-center transition-[width] duration-150 [&_svg]:h-auto [&_svg]:w-full [&_svg]:max-w-none"
                  dangerouslySetInnerHTML={{ __html: svg }}
                />
              </div>
            ) : (
              <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                {t.mermaid.rendering}
              </p>
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {renderError && (
              <p
                dir={isRtl ? "rtl" : "ltr"}
                className="mb-2 text-xs text-[var(--amber-text)]"
              >
                {t.mermaid.renderFallbackNotice}
              </p>
            )}
            <pre
              dir="ltr"
              className="font-mono text-xs leading-relaxed text-[var(--text-secondary)]"
            >
              {sanitized}
            </pre>
          </div>
        )}

        {interactiveNodes && viewMode === "diagram" && !renderError && svg && (
          <div
            dir={isRtl ? "rtl" : "ltr"}
            className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 py-1.5 text-[11px] text-[var(--text-muted)]"
          >
            {t.mermaid.clickNodeHint}
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {expanded && svg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.mermaid.fullscreenAria}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs sm:p-8"
          onClick={closeExpanded}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]"
            style={{ boxShadow: "var(--shadow-modal)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              dir={isRtl ? "rtl" : "ltr"}
              className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-5 py-3.5"
            >
              <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {t.mermaid.fullscreenTitle}
              </h4>
              <button
                type="button"
                onClick={closeExpanded}
                aria-label={t.mermaid.closeAria}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div
              dir="ltr"
              className="bg-dot-grid flex-1 overflow-auto bg-[var(--bg-code)] p-6 sm:p-8"
            >
              <div
                ref={modalSvgRef}
                onClick={(e) => handleDiagramClick(e, true)}
                onKeyDown={(e) => handleDiagramKeyDown(e, true)}
                className="flex min-h-[60vh] items-center justify-center [&_svg]:h-auto [&_svg]:max-w-none"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
