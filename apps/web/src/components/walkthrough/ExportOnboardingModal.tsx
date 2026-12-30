"use client";

import { useEffect, useMemo, useState } from "react";
import { getUiCopy } from "@/lib/i18n";
import { useCopyFeedback, useEscapeKey } from "@/lib/hooks";
import { CheckIcon, CopyIcon, DownloadIcon, XIcon } from "@/components/Icons";

interface ExportOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  owner: string;
  repo: string;
  fullName: string;
  onboardingMarkdown: string;
  language: "en" | "ar";
}

export function ExportOnboardingModal({
  open,
  onClose,
  owner,
  repo,
  fullName,
  onboardingMarkdown,
  language,
}: ExportOnboardingModalProps) {
  const isRtl = language === "ar";
  const t = getUiCopy(language);
  const { copied: copiedMarkdown, copy: copyMarkdown } = useCopyFeedback(2000);
  const { copied: copiedBadge, copy: copyBadge } = useCopyFeedback(2000);
  const [activeOrigin, setActiveOrigin] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setActiveOrigin(window.location.origin);
    }
  }, []);

  const resolvedMarkdown = useMemo(() => {
    if (!activeOrigin || activeOrigin === "http://localhost:3000") {
      return onboardingMarkdown;
    }
    return onboardingMarkdown.replaceAll("http://localhost:3000", activeOrigin);
  }, [activeOrigin, onboardingMarkdown]);

  const previewLines = useMemo(() => {
    const rawLines = resolvedMarkdown.split("\n");
    let inFence = false;
    return rawLines.map((line) => {
      const trimmed = line.trim();
      const isFenceBoundary = trimmed.startsWith("```");
      const insideOrBoundaryFence = inFence || isFenceBoundary;
      if (isFenceBoundary) {
        inFence = !inFence;
      }

      const forceLtr =
        !isRtl ||
        insideOrBoundaryFence ||
        trimmed.startsWith("|") ||
        trimmed.startsWith("- `");
      const useRtl = !forceLtr && /[\u0600-\u06FF]/.test(line);

      return { line, useRtl };
    });
  }, [resolvedMarkdown, isRtl]);

  useEscapeKey(open, onClose);

  if (!open) return null;

  const badgeRelativePath = `/api/badge/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  function handleCopyBadge() {
    const appOrigin =
      activeOrigin ||
      process.env.NEXT_PUBLIC_APP_URL?.trim()?.replace(/\/+$/, "") ||
      "https://basewalk.dev";
    const badgeMarkdown = `[![Walk on Basewalk](${appOrigin}${badgeRelativePath})](${appOrigin}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)})`;
    void copyBadge(badgeMarkdown);
  }

  function handleDownloadMarkdown() {
    const blob = new Blob([resolvedMarkdown], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${repo}-ONBOARDING.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.exportModal.dialogAria}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        dir={isRtl ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
        className="animate-bw-fade-up flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]"
        style={{ boxShadow: "var(--shadow-modal)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-5 py-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {t.exportModal.titlePrefix}{" "}
              <bdi dir="ltr">ONBOARDING.md</bdi>
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {t.exportModal.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyMarkdown(resolvedMarkdown)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
            >
              {copiedMarkdown ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 text-[var(--verified-text)]" />
                  <span>{t.exportModal.copied}</span>
                </>
              ) : (
                <>
                  <CopyIcon className="h-3.5 w-3.5" />
                  <span>{t.exportModal.copy}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-medium text-[var(--accent-solid-text)] transition-colors hover:bg-[var(--accent-solid-hover)]"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>{t.exportModal.download}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.exportModal.closeAria}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Shareable README Badge Embed Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t.exportModal.badgeLabel}
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={badgeRelativePath}
              alt={`Walk ${fullName} on Basewalk`}
              className="h-6 w-auto"
            />
          </div>

          <button
            type="button"
            onClick={handleCopyBadge}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)] hover:text-[var(--text-primary)]"
          >
            {copiedBadge ? (
              <>
                <CheckIcon className="h-3.5 w-3.5 text-[var(--verified-text)]" />
                <span>{t.exportModal.badgeCopied}</span>
              </>
            ) : (
              <>
                <CopyIcon className="h-3.5 w-3.5" />
                <span>{t.exportModal.copyBadge}</span>
              </>
            )}
          </button>
        </div>

        <div className="flex-1 overflow-auto bg-[var(--bg-code)] p-5">
          <pre className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
            {previewLines.map(({ line, useRtl }, idx) => (
              <span
                key={idx}
                dir={useRtl ? "rtl" : "ltr"}
                className={
                  useRtl
                    ? "block text-right font-arabic"
                    : "block text-left font-mono"
                }
              >
                {line || "\u00A0"}
              </span>
            ))}
          </pre>
        </div>
      </div>
    </div>
  );
}
