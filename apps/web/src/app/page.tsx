"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  parseGitHubRepoInput,
  type AudienceMode,
} from "@basewalk/core/schemas";
import { AUDIENCE_MODES, getUiCopy, type UiLanguage } from "@/lib/i18n";
import { BYOK_STORAGE_KEY } from "@/lib/localize-error";
import {
  clearRecentWalks,
  readRecentWalks,
  type RecentWalkEntry,
} from "@/lib/recent-walks";
import { ThemeToggle } from "@/components/ThemeProvider";
import {
  ArrowRightIcon,
  BrandMark,
  CodeIcon,
  GitHubIcon,
  KeyIcon,
} from "@/components/Icons";

const GITHUB_REPO_URL =
  process.env.NEXT_PUBLIC_GITHUB_REPO_URL?.trim() ||
  "https://github.com/Justomar50/basewalk";

const SAMPLE_REPOS: ReadonlyArray<{ slug: string }> = [
  { slug: "honojs/hono" },
  { slug: "pmndrs/zustand" },
  { slug: "colinhacks/zod" },
];

type CodeTokenTone = "kw" | "fn" | "type" | "str" | "muted";

const PREVIEW_CODE_LINES: ReadonlyArray<{
  num: number;
  tokens: ReadonlyArray<{ text: string; tone?: CodeTokenTone }>;
}> = [
  {
    num: 412,
    tokens: [
      { text: "dispatch", tone: "fn" },
      { text: "(" },
      { text: "request", tone: "type" },
      { text: ": " },
      { text: "Request", tone: "type" },
      { text: ", " },
      { text: "executionCtx", tone: "type" },
      { text: "?: " },
      { text: "ExecutionContext", tone: "type" },
      { text: ") {" },
    ],
  },
  {
    num: 413,
    tokens: [
      { text: "  " },
      { text: "const", tone: "kw" },
      { text: " path = " },
      { text: "getPath", tone: "fn" },
      { text: "(request)" },
    ],
  },
  {
    num: 414,
    tokens: [
      { text: "  " },
      { text: "const", tone: "kw" },
      { text: " matchResult = " },
      { text: "this", tone: "kw" },
      { text: ".router." },
      { text: "match", tone: "fn" },
      { text: "(request.method, path)" },
    ],
  },
  {
    num: 415,
    tokens: [
      { text: "  " },
      { text: "const", tone: "kw" },
      { text: " c = " },
      { text: "new", tone: "kw" },
      { text: " " },
      { text: "Context", tone: "type" },
      { text: "(request, { matchResult, executionCtx })" },
    ],
  },
  {
    num: 416,
    tokens: [
      { text: "  " },
      { text: "return", tone: "kw" },
      { text: " " },
      { text: "compose", tone: "fn" },
      { text: "(matchResult[0], " },
      { text: "this", tone: "kw" },
      { text: ".errorHandler)(c)" },
    ],
  },
  {
    num: 417,
    tokens: [{ text: "}" }],
  },
];

function tokenColor(tone?: CodeTokenTone): string {
  switch (tone) {
    case "kw":
      return "text-[var(--accent)] font-medium";
    case "fn":
      return "text-[var(--layer-interface-text)]";
    case "type":
      return "text-[var(--layer-data-text)]";
    case "str":
      return "text-[var(--verified-text)]";
    case "muted":
      return "text-[var(--text-muted)]";
    default:
      return "text-[var(--text-primary)]";
  }
}

export default function HomePage() {
  const router = useRouter();
  const [repoInput, setRepoInput] = useState("");
  const [language, setLanguage] = useState<UiLanguage>("en");
  const [audienceMode, setAudienceMode] = useState<AudienceMode>("beginner");
  const [specimenMode, setSpecimenMode] = useState<AudienceMode>("beginner");
  const [activeSpecimenStep, setActiveSpecimenStep] = useState<number>(2);
  const [apiKey, setApiKey] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentWalks, setRecentWalks] = useState<RecentWalkEntry[]>([]);

  const isRtl = language === "ar";
  const t = getUiCopy(language);

  useEffect(() => {
    setRecentWalks(readRecentWalks());
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
  }, [language, isRtl]);

  function navigateToRepo(targetInput: string) {
    setError(null);

    try {
      const parsed = parseGitHubRepoInput(targetInput);

      try {
        const trimmedKey = apiKey.trim();
        if (trimmedKey) {
          sessionStorage.setItem(BYOK_STORAGE_KEY, trimmedKey);
        } else if (showKeyInput) {
          sessionStorage.removeItem(BYOK_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }

      const targetUrl = `/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}?lang=${language}&mode=${audienceMode}`;
      router.push(targetUrl);
    } catch (err) {
      setError(
        isRtl
          ? t.home.invalidRepoError
          : err instanceof Error
            ? err.message
            : t.home.invalidRepoError
      );
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!repoInput.trim()) return;
    navigateToRepo(repoInput);
  }

  const currentStepObj =
    t.home.specimenSteps.find((s) => s.id === activeSpecimenStep) ??
    t.home.specimenSteps[0]!;

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className={`min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] ${isRtl ? "font-arabic" : ""}`}
    >
      {/* Top Navigation */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-5 w-5 text-[var(--accent)]" />
            <span className="font-display text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              Basewalk
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">GitHub</span>
            </a>

            <span
              aria-hidden="true"
              className="h-4 w-px bg-[var(--border-subtle)]"
            />

            <div
              role="group"
              aria-label={t.langToggle.ariaLabel}
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setLanguage("en")}
                aria-pressed={language === "en"}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  language === "en"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.langToggle.en}
              </button>
              <button
                type="button"
                onClick={() => setLanguage("ar")}
                aria-pressed={language === "ar"}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  language === "ar"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.langToggle.ar}
              </button>
            </div>

            <ThemeToggle variant="ghost" isRtl={isRtl} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        {/* First Viewport */}
        <section className="grid grid-cols-1 items-center gap-10 py-12 lg:grid-cols-12 lg:gap-12 lg:py-20">
          {/* Start Column: Thesis + Command Input */}
          <div className="lg:col-span-6">
            <h1 className="font-display text-4xl font-semibold leading-[1.12] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[3.1rem]">
              {isRtl ? (
                <>
                  افهم أي مشروع على <bdi dir="ltr">GitHub</bdi>
                  <br />
                  <span className="text-[var(--text-secondary)]">
                    {t.home.heroLine2}
                  </span>
                </>
              ) : (
                <>
                  {t.home.heroLine1}
                  <br />
                  <span className="text-[var(--text-secondary)]">
                    {t.home.heroLine2}
                  </span>
                </>
              )}
            </h1>

            <p className="mt-5 max-w-[50ch] text-[15.5px] leading-relaxed text-[var(--text-secondary)]">
              {t.home.heroSubtitleBeforeCode}{" "}
              <code className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
                <bdi dir="ltr">ONBOARDING.md</bdi>
              </code>{" "}
              {t.home.heroSubtitleAfterCode}
            </p>

            {/* Command-Bar Repo Input */}
            <form onSubmit={handleSubmit} className="mt-8 space-y-3.5">
              <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 transition-colors focus-within:border-[var(--accent-solid)] sm:flex-row sm:items-center">
                <div dir="ltr" className="flex min-w-0 flex-1 items-center">
                  <span className="hidden select-none pl-3 font-mono text-xs text-[var(--text-muted)] sm:inline">
                    github.com/
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder={t.home.repoPlaceholder}
                    aria-label={t.home.repoInputAriaLabel}
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none sm:pl-1"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent-solid)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-colors hover:bg-[var(--accent-solid-hover)]"
                >
                  <span>{t.home.walkRepoCta}</span>
                  <ArrowRightIcon
                    className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`}
                  />
                </button>
              </div>

              {/* Compact Audience Selector + BYOK Inline Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="radiogroup"
                  aria-label={t.audience.ariaLabel}
                  className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-xs"
                >
                  {AUDIENCE_MODES.map((m) => {
                    const active = audienceMode === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setAudienceMode(m.value);
                          setSpecimenMode(m.value);
                        }}
                        className={`rounded-md px-3 py-1 font-medium transition-colors ${
                          active
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {isRtl ? m.ar : m.en}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowKeyInput((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                >
                  <KeyIcon className="h-3.5 w-3.5" />
                  <span>
                    {showKeyInput ? t.home.hideApiKey : t.home.useOwnKey}
                  </span>
                </button>
              </div>

              {showKeyInput && (
                <div>
                  <input
                    type="password"
                    dir="ltr"
                    autoComplete="off"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="GEMINI_API_KEY (kept in sessionStorage only)"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--accent-solid)]"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--danger-text)]"
                >
                  {error}
                </div>
              )}
            </form>

            {/* Quick-Try Live Strip */}
            <div className="mt-7 space-y-3 border-t border-[var(--border-subtle)] pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {t.home.tryLive}
                </span>
                {SAMPLE_REPOS.map((sample) => (
                  <button
                    key={sample.slug}
                    type="button"
                    onClick={() => {
                      setRepoInput(sample.slug);
                      navigateToRepo(sample.slug);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)] hover:text-[var(--text-primary)]"
                  >
                    <bdi dir="ltr">{sample.slug}</bdi>
                  </button>
                ))}
              </div>

              {recentWalks.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {t.home.recentWalks}
                  </span>
                  {recentWalks.map((item) => (
                    <button
                      key={item.fullName}
                      type="button"
                      onClick={() => {
                        router.push(
                          `/${encodeURIComponent(item.owner)}/${encodeURIComponent(item.repo)}?lang=${language}&mode=${item.audienceMode}`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)] hover:text-[var(--text-primary)]"
                    >
                      <bdi dir="ltr">{item.fullName}</bdi>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentWalks();
                      setRecentWalks([]);
                    }}
                    className="text-[11px] text-[var(--text-muted)] underline-offset-4 transition-colors hover:text-[var(--text-primary)] hover:underline"
                  >
                    {t.home.clearRecent}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* End Column: Interactive Walkthrough Example */}
          <div className="lg:col-span-6">
            <div className="bg-dot-grid rounded-2xl border border-[var(--border-subtle)] p-2">
              <div className="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-sidebar)]">
              {/* Example Frame Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-[var(--text-primary)]">
                    <bdi dir="ltr">honojs/hono</bdi>
                  </span>
                  <span className="text-[var(--border-strong)]">/</span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {t.home.specimenLiveLabel}
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label={t.home.specimenPreviewAria}
                  className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-[11px]"
                >
                  {AUDIENCE_MODES.map((m) => {
                    const active = specimenMode === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSpecimenMode(m.value)}
                        className={`rounded px-2.5 py-0.5 font-medium transition-colors ${
                          active
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {isRtl ? m.ar : m.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Example Prose + Interactive Step Selector */}
              <div className="space-y-4 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-4">
                <p className="text-[13.5px] leading-relaxed text-[var(--text-primary)]">
                  {t.home.specimenCopy[specimenMode]}
                </p>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {t.home.specimenSteps.map((step) => {
                    const active = activeSpecimenStep === step.id;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => setActiveSpecimenStep(step.id)}
                        className={`rounded-lg border px-2.5 py-2 text-xs leading-snug transition-colors ${
                          isRtl ? "text-right" : "text-left"
                        } ${
                          active
                            ? "border-[var(--accent-solid)] bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {step.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Example Code Pane */}
              <div dir="ltr" className="bg-[var(--bg-code)]">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-2">
                  <div className="flex items-center gap-2 font-mono text-[11.5px] text-[var(--text-primary)]">
                    <CodeIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <span>src/hono-base.ts</span>
                  </div>
                  <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                    {currentStepObj.rangeLabel}
                  </span>
                </div>

                <pre className="overflow-x-auto py-3 font-mono text-[12px] leading-[1.7]">
                  {PREVIEW_CODE_LINES.map((line) => {
                    const highlighted = currentStepObj.lines.includes(line.num);
                    return (
                      <div
                        key={line.num}
                        className={`flex px-4 transition-colors duration-150 ${
                          highlighted ? "bg-[var(--accent-soft)]" : ""
                        }`}
                      >
                        <span
                          className={`mr-4 inline-block w-8 shrink-0 select-none text-right tabular-nums ${
                            highlighted
                              ? "font-medium text-[var(--accent)]"
                              : "text-[var(--text-muted)] opacity-55"
                          }`}
                        >
                          {line.num}
                        </span>
                        <span className="whitespace-pre">
                          {line.tokens.map((tok, i) => (
                            <span key={i} className={tokenColor(tok.tone)}>
                              {tok.text}
                            </span>
                          ))}
                        </span>
                      </div>
                    );
                  })}
                </pre>

                <div
                  dir={isRtl ? "rtl" : "ltr"}
                  className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-2 text-[11px] text-[var(--text-muted)]"
                >
                  <span>{t.home.specimenFooterNote}</span>
                  <button
                    type="button"
                    onClick={() => navigateToRepo("honojs/hono")}
                    className="font-medium text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
                  >
                    {t.home.openFullWalkthrough}
                  </button>
                </div>
              </div>
              </div>
            </div>
          </div>
        </section>

        {/* Below-the-Fold Specification Ledger */}
        <section className="border-t border-[var(--border-subtle)] py-16">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[1.75rem]">
              {t.home.ledgerHeading}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {t.home.ledgerSubheading}
            </p>
          </div>

          <ul className="mt-10 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {t.home.ledgerItems.map((item) => (
              <li
                key={item.id}
                className="grid grid-cols-1 items-baseline gap-2.5 py-5 md:grid-cols-12 md:gap-6"
              >
                <h3 className="font-display text-[15px] font-semibold text-[var(--text-primary)] md:col-span-3">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)] md:col-span-6">
                  {item.description}
                </p>
                <span className="font-mono text-xs text-[var(--text-muted)] md:col-span-3 md:text-end">
                  <bdi dir="ltr">{item.spec}</bdi>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-5 py-7 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="max-w-xl leading-relaxed">{t.home.footerPrivacy}</p>
          <div className="flex shrink-0 items-center gap-3">
            <span>{t.home.footerBrand}</span>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[var(--text-secondary)] underline-offset-4 transition-colors hover:text-[var(--text-primary)] hover:underline"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
