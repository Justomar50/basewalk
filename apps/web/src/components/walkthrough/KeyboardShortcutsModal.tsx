"use client";

import { getUiCopy } from "@/lib/i18n";
import { useEscapeKey } from "@/lib/hooks";
import { XIcon } from "@/components/Icons";

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  language: "en" | "ar";
}

export function KeyboardShortcutsModal({
  open,
  onClose,
  language,
}: KeyboardShortcutsModalProps) {
  const isRtl = language === "ar";
  const t = getUiCopy(language);

  useEscapeKey(open, onClose);

  if (!open) return null;

  const rows: Array<{ keys: string[]; label: string }> = [
    { keys: ["J"], label: t.shortcuts.nextChapter },
    { keys: ["K"], label: t.shortcuts.prevChapter },
    { keys: ["1", "2", "3", "4"], label: t.shortcuts.switchPanels },
    { keys: ["/"], label: t.shortcuts.filterFiles },
    { keys: ["?"], label: t.shortcuts.toggleHelp },
    { keys: ["Esc"], label: t.shortcuts.closeModal },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.shortcuts.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        dir={isRtl ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
        className="animate-bw-fade-up w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]"
        style={{ boxShadow: "var(--shadow-modal)" }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-5 py-3.5">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            {t.shortcuts.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.shortcuts.closeAria}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <ul className="divide-y divide-[var(--border-subtle)] px-5 py-2">
          {rows.map((row) => (
            <li
              key={row.label}
              className="flex items-center justify-between gap-4 py-2.5 text-xs"
            >
              <span className="text-[var(--text-secondary)]">{row.label}</span>
              <span dir="ltr" className="inline-flex shrink-0 items-center gap-1">
                {row.keys.map((k) => (
                  <kbd
                    key={k}
                    className="inline-flex min-w-[24px] items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-primary)]"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
