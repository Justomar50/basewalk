"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { Citation } from "@basewalk/core/schemas";
import { getUiCopy } from "@/lib/i18n";
import { isSafeGitHubUrl, useCopyFeedback } from "@/lib/hooks";
import { useTheme } from "@/components/ThemeProvider";
import {
  CheckIcon,
  CodeIcon,
  CopyIcon,
  ExternalLinkIcon,
  ShieldCheckIcon,
  WrapTextIcon,
  XIcon,
} from "@/components/Icons";

interface CodeViewerProps {
  citation: Citation | null;
  repoHtmlUrl: string;
  gitRef: string;
  isRtl?: boolean;
  compact?: boolean;
  fillHeight?: boolean;
  onClose?: () => void;
  maxHeightClass?: string;
}

const EXTENSION_TO_SHIKI_LANG: Record<string, string> = {
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  tsx: "tsx",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
  py: "python",
  go: "go",
  rs: "rust",
  json: "json",
  jsonc: "jsonc",
  yml: "yaml",
  yaml: "yaml",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  sql: "sql",
  css: "css",
  scss: "scss",
  html: "html",
  htm: "html",
  md: "markdown",
  mdx: "mdx",
  toml: "toml",
  xml: "xml",
};

function detectShikiLang(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  const fileName = normalized.split("/").pop() ?? "";
  const lowerFileName = fileName.toLowerCase();

  if (
    lowerFileName === "dockerfile" ||
    lowerFileName.startsWith("dockerfile.")
  ) {
    return "dockerfile";
  }

  const dotIdx = lowerFileName.lastIndexOf(".");
  if (dotIdx === -1 || dotIdx === lowerFileName.length - 1) {
    return "text";
  }

  const ext = lowerFileName.slice(dotIdx + 1);
  return EXTENSION_TO_SHIKI_LANG[ext] ?? "text";
}

function splitFilePath(filePath: string): {
  fileName: string;
  dirPath: string;
} {
  const normalized = filePath.replace(/\\/g, "/");
  const lastSlash = normalized.lastIndexOf("/");
  if (lastSlash === -1) {
    return { fileName: normalized, dirPath: "" };
  }
  return {
    fileName: normalized.slice(lastSlash + 1),
    dirPath: normalized.slice(0, lastSlash),
  };
}

function buildSafeGitHubFileUrl(
  htmlUrl: string,
  gitRef: string,
  citation: Citation
): string | null {
  if (!isSafeGitHubUrl(htmlUrl)) return null;
  const encodedRef = encodeURIComponent(gitRef);
  const encodedPath = citation.filePath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return `${htmlUrl}/blob/${encodedRef}/${encodedPath}#L${citation.startLine}-L${citation.endLine}`;
}

export function CodeViewer({
  citation,
  repoHtmlUrl,
  gitRef,
  isRtl = false,
  compact = false,
  fillHeight = false,
  onClose,
  maxHeightClass = "max-h-[72vh]",
}: CodeViewerProps) {
  const { theme } = useTheme();
  const t = getUiCopy(isRtl ? "ar" : "en");
  const { copied, copy } = useCopyFeedback(1800);
  const [highlightedHtml, setHighlightedHtml] = useState<string | null>(null);
  const [wrapLines, setWrapLines] = useState<boolean>(compact);

  const snippet = citation?.verified ? (citation.snippet ?? "") : null;
  const lang = citation ? detectShikiLang(citation.filePath) : "text";
  const shikiTheme = theme === "dark" ? "github-dark-default" : "github-light";

  useEffect(() => {
    let cancelled = false;

    if (snippet === null || snippet === "") {
      setHighlightedHtml(null);
      return;
    }

    async function highlight() {
      try {
        const { codeToHtml } = await import("shiki");
        let html: string;
        try {
          html = await codeToHtml(snippet ?? "", {
            lang,
            theme: shikiTheme,
          });
        } catch {
          html = await codeToHtml(snippet ?? "", {
            lang: "text",
            theme: shikiTheme,
          });
        }
        if (!cancelled) {
          setHighlightedHtml(html);
        }
      } catch {
        if (!cancelled) {
          setHighlightedHtml(null);
        }
      }
    }

    void highlight();

    return () => {
      cancelled = true;
    };
  }, [snippet, lang, shikiTheme]);

  const githubFileUrl = citation
    ? buildSafeGitHubFileUrl(repoHtmlUrl, gitRef, citation)
    : null;

  const pathParts = citation ? splitFilePath(citation.filePath) : null;

  const startLineStyle = citation
    ? ({
        "--start-line": Math.max(0, citation.startLine - 1),
      } as CSSProperties)
    : undefined;

  return (
    <div
      dir="ltr"
      className={
        compact
          ? `flex flex-col overflow-hidden bg-[var(--bg-code)] ${
              fillHeight ? "h-full min-h-0 flex-1" : ""
            }`
          : `flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)] ${
              fillHeight ? "h-full min-h-0 flex-1" : ""
            }`
      }
    >
      {/* File Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <CodeIcon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          {citation && pathParts ? (
            <div
              title={citation.filePath}
              className="flex min-w-0 flex-col leading-tight"
            >
              <div className="flex items-center gap-1.5">
                <span className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {pathParts.fileName}
                </span>
                <span
                  title={
                    citation.verified
                      ? t.codeViewer.verifiedTitle
                      : t.codeViewer.unverifiedTitle
                  }
                  aria-label={
                    citation.verified
                      ? t.codeViewer.verifiedAria
                      : t.codeViewer.unverifiedAria
                  }
                  className={
                    citation.verified
                      ? "inline-flex shrink-0 text-[var(--verified-text)]"
                      : "inline-flex shrink-0 text-[var(--amber-text)]"
                  }
                >
                  <ShieldCheckIcon className="h-3.5 w-3.5" />
                </span>
              </div>
              {pathParts.dirPath && (
                <span className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
                  {pathParts.dirPath}
                </span>
              )}
            </div>
          ) : (
            <span className="truncate text-xs text-[var(--text-muted)]">
              {t.codeViewer.selectCitationPrompt}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {citation && (
            <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
              L{citation.startLine}-L{citation.endLine}
            </span>
          )}

          {snippet !== null && snippet !== "" && (
            <button
              type="button"
              onClick={() => setWrapLines((prev) => !prev)}
              aria-pressed={wrapLines}
              aria-label={
                wrapLines ? t.codeViewer.disableWrap : t.codeViewer.enableWrap
              }
              title={
                wrapLines ? t.codeViewer.disableWrap : t.codeViewer.wrapTitle
              }
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                wrapLines
                  ? "border-[var(--accent-solid)]/50 bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              }`}
            >
              <WrapTextIcon className="h-3.5 w-3.5" />
            </button>
          )}

          {snippet !== null && snippet !== "" && (
            <button
              type="button"
              onClick={() => void copy(snippet)}
              aria-label={t.codeViewer.copySnippet}
              title={copied ? t.codeViewer.copied : t.codeViewer.copySnippet}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              {copied ? (
                <CheckIcon className="h-3.5 w-3.5 text-[var(--verified-text)]" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {githubFileUrl && (
            <a
              href={githubFileUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={t.codeViewer.openOnGitHub}
              title={t.codeViewer.openOnGitHub}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--accent)]"
            >
              <ExternalLinkIcon className="h-3.5 w-3.5" />
            </a>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t.codeViewer.closeAria}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <XIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Code Body */}
      <div
        className={
          fillHeight
            ? "min-h-0 flex-1 overflow-auto"
            : `${maxHeightClass} overflow-auto`
        }
      >
        {citation?.verified ? (
          snippet === "" ? (
            <p
              dir={isRtl ? "rtl" : "ltr"}
              className="px-6 py-12 text-center text-xs text-[var(--text-muted)]"
            >
              {t.codeViewer.emptyFile}
            </p>
          ) : highlightedHtml ? (
            <div
              className={
                wrapLines ? "basewalk-shiki basewalk-shiki-wrap" : "basewalk-shiki"
              }
              style={startLineStyle}
              dangerouslySetInnerHTML={{ __html: highlightedHtml }}
            />
          ) : (
            <pre className="py-3 font-mono text-[12px] leading-[1.65] text-[var(--text-primary)]">
              {(snippet ?? "").split("\n").map((line, idx) => (
                <div
                  key={idx}
                  className="flex px-3 hover:bg-[var(--accent-soft)]"
                >
                  <span className="mr-3 inline-block w-8 shrink-0 select-none text-right text-[var(--text-muted)] opacity-55 tabular-nums">
                    {citation.startLine + idx}
                  </span>
                  <span
                    className={
                      wrapLines
                        ? "whitespace-pre-wrap break-all"
                        : "whitespace-pre"
                    }
                  >
                    {line}
                  </span>
                </div>
              ))}
            </pre>
          )
        ) : (
          <p
            dir={isRtl ? "rtl" : "ltr"}
            className="px-6 py-12 text-center text-xs text-[var(--text-muted)]"
          >
            {citation
              ? t.codeViewer.unverifiedBody
              : t.codeViewer.emptySelectionBody}
          </p>
        )}
      </div>
    </div>
  );
}
