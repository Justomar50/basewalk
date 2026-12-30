# Contributing to Basewalk

Thank you for your interest in contributing to Basewalk. This guide covers the repository layout, local development setup, required verification checks, and engineering conventions.

## Repository Structure

Basewalk is a TypeScript npm workspaces monorepo:

- `apps/web` — Next.js 15 (App Router) frontend, streaming API routes, file inspector, dynamic OpenGraph images, and embeddable SVG README badge
- `apps/worker` — BullMQ background worker for long-running repository analysis
- `packages/core` — GitHub tarball fetcher, multi-language file ranker, deterministic repo fact & import-graph parsers, multi-provider AI failover router, exact-line citation verifier, and `ONBOARDING.md` exporter
- `packages/db` — Supabase PostgreSQL migrations (`0001`–`0005`) and Commit-SHA cache helpers

## Prerequisites

- Node.js 20+ and npm
- At least one free AI provider API key (`GEMINI_API_KEY`, `GROQ_API_KEY`, `NVIDIA_API_KEY`, `SAMBANOVA_API_KEY`, or `OPENROUTER_API_KEY`)
- Optional: a free GitHub Personal Access Token (`GITHUB_TOKEN`) to raise GitHub API limits from 60 to 5,000 requests/hour
- Optional: a free Supabase project for persistent Commit-SHA caching

## Local Development Setup

1. Fork and clone the repository:

```bash
git clone https://github.com/Justomar50/basewalk.git
cd basewalk
```

2. Create your local environment file (never commit `.env` or `apps/web/.env.local`):

```bash
cp .env.example apps/web/.env.local
```

3. Install dependencies and start the web app:

```bash
npm install
npm run dev
```

Open `http://localhost:3000` and paste any public GitHub repository (`owner/repo` or full URL).

## Required Checks Before Opening a PR

Every pull request must pass all three workspace checks with exit code 0:

```bash
npm test
npm run typecheck
npm run build
```

When adding or modifying logic in `packages/core` (file ranking, citation verification, parsers, provider failover, or Markdown export), include corresponding unit tests under `packages/core/src/__tests__/`.

## Engineering Guidelines

- **Zero-Hallucination Grounding:** Never bypass deterministic citation verification or fabricate line ranges, commit SHAs, or environment variables.
- **Bilingual Parity (English & Arabic RTL):** Any user-facing UI strings added in `apps/web` must be placed in `apps/web/src/lib/i18n.ts` with natural, idiomatic copy in both English and Arabic (RTL-safe, wrapping Latin identifiers and paths in `<bdi dir="ltr">` where appropriate).
- **Strict TypeScript:** Avoid `any` and keep shared types aligned across `@basewalk/core`, `@basewalk/db`, and `@basewalk/web`.
- **Clean Copy & Commits:** Use concise, direct language with no emojis in UI copy, documentation, or commit messages. Follow Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`).
- **Security & Secrets:** Never commit `.env`, `.env.local`, API keys, or tokens. Keep all tarball and file-inspector size/path guards intact.

## Reporting Bugs & Proposing Features

- For bugs, include the target repository (`owner/repo`), language/mode selected, and the exact error message or unexpected behavior.
- For larger architectural changes, open an issue first to align on design before submitting a pull request.
