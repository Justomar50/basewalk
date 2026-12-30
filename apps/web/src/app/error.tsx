"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangleIcon, BrandMark, RefreshIcon } from "@/components/Icons";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error("[app/error] Unhandled route error:", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-6 inline-flex items-center gap-2.5 text-[var(--text-primary)]">
        <BrandMark className="h-6 w-6 text-[var(--accent)]" />
        <span className="font-display text-base font-semibold tracking-tight">
          Basewalk
        </span>
      </div>

      <div
        className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-left"
        style={{ boxShadow: "var(--shadow-soft)" }}
      >
        <div className="flex items-start gap-3">
          <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger-text)]" />
          <div className="space-y-2">
            <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Something went wrong
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              An unexpected error interrupted this page. You can retry the
              request or return to the home page.
            </p>
            {error.digest && (
              <p className="font-mono text-xs text-[var(--text-muted)]">
                Reference: {error.digest}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 py-2 text-xs font-semibold text-[var(--accent-solid-text)] transition-colors hover:bg-[var(--accent-solid-hover)]"
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            <span>Try again</span>
          </button>

          <Link
            href="/"
            className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
