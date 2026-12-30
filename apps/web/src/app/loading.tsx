import { BrandMark } from "@/components/Icons";

export default function Loading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6 sm:px-6">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
        <div className="inline-flex items-center gap-2.5">
          <BrandMark className="h-5 w-5 text-[var(--accent)]" />
          <span className="font-display text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            Basewalk
          </span>
        </div>
        <div className="h-7 w-28 animate-pulse rounded-lg bg-[var(--bg-inset)]" />
      </div>

      <div className="mx-auto mt-12 w-full max-w-4xl space-y-5">
        <div className="h-8 w-2/3 animate-pulse rounded-lg bg-[var(--bg-inset)]" />
        <div className="h-4 w-full animate-pulse rounded bg-[var(--bg-inset)]" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-[var(--bg-inset)]" />

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="h-28 animate-pulse rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
          <div className="h-28 animate-pulse rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
          <div className="h-28 animate-pulse rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
        </div>
      </div>
    </main>
  );
}
