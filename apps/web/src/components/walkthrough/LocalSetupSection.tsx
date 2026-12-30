"use client";

import type { AnalyzedRepositoryResult } from "@basewalk/core/schemas";
import { getUiCopy } from "@/lib/i18n";
import { useIndexedCopyFeedback } from "@/lib/hooks";
import { AlertTriangleIcon, CheckIcon, CopyIcon } from "@/components/Icons";

interface LocalSetupSectionProps {
  setupGuide: AnalyzedRepositoryResult["walkthrough"]["setupGuide"];
  language: "en" | "ar";
}

const RISKY_COMMAND_REGEX =
  /\b(curl|wget)\b[^|]*\|\s*(sh|bash|zsh)\b|\brm\s+-rf\b|\beval\s+/i;

const DIFFICULTY_STYLES: Record<
  "quick" | "moderate" | "involved",
  { bgVar: string; textVar: string }
> = {
  quick: { bgVar: "var(--verified-bg)", textVar: "var(--verified-text)" },
  moderate: { bgVar: "var(--accent-soft)", textVar: "var(--accent)" },
  involved: { bgVar: "var(--amber-soft)", textVar: "var(--amber-text)" },
};

function formatStepNumber(n: number): string {
  return String(n).padStart(2, "0");
}

export function LocalSetupSection({
  setupGuide,
  language,
}: LocalSetupSectionProps) {
  const isRtl = language === "ar";
  const t = getUiCopy(language);
  const { copiedIdx, copyAt } = useIndexedCopyFeedback(1800);

  const difficultyStyle = DIFFICULTY_STYLES[setupGuide.difficulty];
  const difficultyLabel = t.setup.difficulty[setupGuide.difficulty];

  return (
    <section
      id="section-setup"
      className="scroll-mt-20 space-y-7 border-t border-[var(--border-subtle)] pt-10"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          {t.setup.heading}
        </h2>
        <span
          className="rounded-md px-2 py-0.5 text-xs font-medium"
          style={{
            backgroundColor: difficultyStyle.bgVar,
            color: difficultyStyle.textVar,
          }}
        >
          {difficultyLabel}
        </span>
        {typeof setupGuide.estimatedMinutes === "number" && (
          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            ~{setupGuide.estimatedMinutes} {t.setup.minutesUnit}
          </span>
        )}
      </div>

      {setupGuide.expectedOutcome && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--verified-bg)]/60 px-4 py-3 text-sm leading-relaxed text-[var(--text-primary)]">
          <span className="font-semibold text-[var(--verified-text)]">
            {t.setup.expectedOutcome}
          </span>
          {setupGuide.expectedOutcome}
        </div>
      )}

      {/* Prerequisites */}
      {setupGuide.prerequisites.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            {t.setup.prerequisites}
          </h3>
          <ul className="space-y-1.5 text-sm text-[var(--text-secondary)]">
            {setupGuide.prerequisites.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--border-strong)]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Environment Variables Table */}
      {setupGuide.envVars.length > 0 && (
        <div id="section-env" className="scroll-mt-20 space-y-3">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            {t.setup.envVariables}
          </h3>
          <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/40">
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
                <tr>
                  <th
                    className={`px-4 py-2.5 font-medium ${isRtl ? "text-right" : "text-left"}`}
                  >
                    {t.setup.envColVariable}
                  </th>
                  <th
                    className={`px-4 py-2.5 font-medium ${isRtl ? "text-right" : "text-left"}`}
                  >
                    {t.setup.envColRequired}
                  </th>
                  <th
                    className={`px-4 py-2.5 font-medium ${isRtl ? "text-right" : "text-left"}`}
                  >
                    {t.setup.envColDetails}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                {setupGuide.envVars.map((env, i) => (
                  <tr key={i}>
                    <td className="px-4 py-3 align-top font-mono font-medium text-[var(--accent)]">
                      <bdi dir="ltr">{env.name}</bdi>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          env.required
                            ? "bg-[var(--amber-soft)] text-[var(--amber-text)]"
                            : "bg-[var(--bg-inset)] text-[var(--text-muted)]"
                        }`}
                      >
                        {env.required ? t.setup.required : t.setup.optional}
                      </span>
                    </td>
                    <td className="space-y-1.5 px-4 py-3">
                      <p className="text-[var(--text-primary)]">
                        {env.description}
                      </p>
                      {env.whereToGet && (
                        <p className="text-[11.5px] text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {t.setup.whereToGet}
                          </span>
                          {env.whereToGet}
                        </p>
                      )}
                      {env.example && (
                        <p className="text-[11.5px] text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {t.setup.example}
                          </span>
                          <code className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                            <bdi dir="ltr">{env.example}</bdi>
                          </code>
                        </p>
                      )}
                      {env.impactIfMissing && (
                        <p className="text-[11.5px] text-[var(--amber-text)]">
                          <span className="font-semibold">
                            {t.setup.ifMissing}
                          </span>
                          {env.impactIfMissing}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Terminal Steps */}
      <div className="space-y-4">
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
          {t.setup.commands}
        </h3>
        <ol className="space-y-5">
          {setupGuide.steps.map((step, idx) => {
            const command = step.command;
            const isRisky = command ? RISKY_COMMAND_REGEX.test(command) : false;

            return (
              <li key={idx} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    <span className="font-mono text-xs text-[var(--accent)] tabular-nums">
                      {formatStepNumber(idx + 1)}{" "}
                    </span>
                    {step.title}
                  </p>
                  {isRisky && (
                    <span className="inline-flex items-center gap-1 rounded bg-[var(--amber-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--amber-text)]">
                      <AlertTriangleIcon className="h-3 w-3 shrink-0" />
                      <span>{t.setup.reviewBeforeRunning}</span>
                    </span>
                  )}
                </div>

                {command && (
                  <div
                    dir="ltr"
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)] px-3.5 py-2.5 font-mono text-xs text-[var(--text-primary)]"
                  >
                    <code className="overflow-x-auto">{command}</code>
                    <button
                      type="button"
                      onClick={() => void copyAt(command, idx)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <CheckIcon className="h-3 w-3 text-[var(--verified-text)]" />
                          <span>{t.setup.copied}</span>
                        </>
                      ) : (
                        <>
                          <CopyIcon className="h-3 w-3" />
                          <span>{t.setup.copy}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {step.notes && (
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    {step.notes}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {setupGuide.sourceFiles.length > 0 && (
        <p className="border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)]">
          {t.setup.parsedFrom}
          {setupGuide.sourceFiles.map((f) => (
            <code
              key={f}
              className="mx-1 rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
            >
              <bdi dir="ltr">{f}</bdi>
            </code>
          ))}
        </p>
      )}
    </section>
  );
}
