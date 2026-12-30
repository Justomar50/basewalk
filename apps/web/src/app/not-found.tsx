import Link from "next/link";
import { ArrowRightIcon, BrandMark } from "@/components/Icons";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-6 inline-flex items-center gap-2.5 text-[var(--text-primary)]">
        <BrandMark className="h-6 w-6 text-[var(--accent)]" />
        <span className="font-display text-base font-semibold tracking-tight">
          Basewalk
        </span>
      </div>

      <p className="font-mono text-xs font-medium text-[var(--text-muted)]">
        404 · Not Found
      </p>

      <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
        This page or repository path does not exist.
      </h1>

      <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
        Check the repository URL or return to the home page to start a new
        codebase walkthrough.
      </p>

      <Link
        href="/"
        className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-solid-text)] transition-colors hover:bg-[var(--accent-solid-hover)]"
      >
        <span>Back to Basewalk</span>
        <ArrowRightIcon className="h-4 w-4" />
      </Link>
    </main>
  );
}
