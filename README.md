# Basewalk

**Read any GitHub repository in five focused minutes.**

Basewalk is an open-core AI codebase explainer and living documentation platform built for humans:

- **Three Audience Modes (English & Arabic RTL):** Switch between Beginner, Developer, and Founder perspectives—starting with the mental model and user journey before diving into code.
- **Zero-Hallucination Grounded Citations:** Every file path and line range is verified deterministically against the real repository archive before rendering.
- **Interactive File Tree & Clickable Architecture Graph:** Browse repository files directly in the right inspector rail or click diagram nodes to open matching source files.
- **Git History Storyteller:** Turns commit logs and releases into chronological eras anchored to verified commit SHAs and dates.
- **Agentic Grounded Code Chat:** Searches and reads repository files on demand via tool calling (`search_code`, `read_file_range`) with clickable inline citations.
- **Auto Environment Setup & 1-Click `ONBOARDING.md` + README Badge:** Generates local setup instructions and an embeddable SVG badge for any repository.

## Monorepo Layout

- `apps/web` — Next.js 15 (App Router) frontend, streaming API routes, dynamic SVG README badge, and file inspector
- `apps/worker` — BullMQ background worker for long-running repository analysis
- `packages/core` — GitHub tarball fetcher, smart file ranker, deterministic repo fact & import-graph parsers, multi-provider AI failover router, citation verifier, and `ONBOARDING.md` exporter
- `packages/db` — Supabase PostgreSQL schema, migrations (`0001`–`0004`), and Commit-SHA cache helpers

## Quick Start (Local Development)

```bash
cp .env.example apps/web/.env.local
# Add at least one free AI key (GEMINI_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY)
npm install
npm run dev
```

Open `http://localhost:3000` and paste any public GitHub repository (`owner/repo` or full URL).

## $0 Free-Tier Production Stack

Basewalk is engineered to launch and scale on a **$0/month** stack:

1. **Multi-Provider Free AI Auto-Failover (No Credit Card):** Configure any combination of `GEMINI_API_KEY` (or comma-separated `GEMINI_API_KEYS`), `GROQ_API_KEY`, `NVIDIA_API_KEY`, `SAMBANOVA_API_KEY`, `COHERE_API_KEY`, and `OPENROUTER_API_KEY`. If one free tier hits a `429` quota limit, `402`, or `5xx` error, Basewalk automatically fails over to the next provider with a cooldown circuit breaker.
2. **Free GitHub Token (`GITHUB_TOKEN`):** Generate a free Personal Access Token in GitHub Settings to raise your public repo API limit from 60 req/hr to 5,000 req/hr.
3. **Supabase Free Tier:** Run migrations `0001_init.sql` through `0004_git_history_cache.sql` in `packages/db/supabase/migrations/` to enable Commit-SHA caching for walkthroughs and Git history.
4. **Upstash Redis Free Tier (Optional):** Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for distributed rate limiting on Vercel Serverless (falls back to in-memory limiting when unset).
5. **Vercel Hobby Deploy:** Import the repository in Vercel with Root Directory `apps/web` and add your environment variables.

## Embed a README Badge

Add a live Basewalk badge to any public GitHub repository's `README.md`:

```markdown
[![Walk on Basewalk](https://your-domain.com/api/badge/owner/repo)](https://your-domain.com/owner/repo)
```

Optional query params: `?theme=light` or `?lang=ar`.

## Verification Commands

```bash
npm test
npm run typecheck
npm run build
```
