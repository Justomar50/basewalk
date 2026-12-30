# Basewalk

[![Walk on Basewalk](https://basewalk-mauve.vercel.app/api/badge/Justomar50/basewalk)](https://basewalk-mauve.vercel.app/Justomar50/basewalk)

**Understand any GitHub repository in five focused minutes.**

Basewalk is an open-core AI codebase explainer and living documentation platform. Paste any public GitHub repository to get a structured walkthrough grounded in exact, verified source lines—complete with an interactive file tree, clickable Mermaid architecture graph, Git history eras, grounded code chat, local setup steps, and one-click `ONBOARDING.md` export.

**Live Demo:** [https://basewalk-mauve.vercel.app](https://basewalk-mauve.vercel.app)

## Try Pre-Warmed Walkthroughs

These flagship repositories are pre-cached in Supabase for instant loading in both English and Arabic (RTL):

| Repository | Ecosystem | English | Arabic (RTL) |
| :--- | :--- | :--- | :--- |
| `honojs/hono` | TypeScript Web Framework | [Open EN](https://basewalk-mauve.vercel.app/honojs/hono) | [Open AR](https://basewalk-mauve.vercel.app/honojs/hono?lang=ar) |
| `pmndrs/zustand` | TypeScript State Management | [Open EN](https://basewalk-mauve.vercel.app/pmndrs/zustand) | [Open AR](https://basewalk-mauve.vercel.app/pmndrs/zustand?lang=ar) |
| `colinhacks/zod` | TypeScript Schema Validation | [Open EN](https://basewalk-mauve.vercel.app/colinhacks/zod) | [Open AR](https://basewalk-mauve.vercel.app/colinhacks/zod?lang=ar) |
| `trpc/trpc` | TypeScript Monorepo | [Open EN](https://basewalk-mauve.vercel.app/trpc/trpc) | [Open AR](https://basewalk-mauve.vercel.app/trpc/trpc?lang=ar) |
| `fastapi/fastapi` | Python API Framework | [Open EN](https://basewalk-mauve.vercel.app/fastapi/fastapi) | [Open AR](https://basewalk-mauve.vercel.app/fastapi/fastapi?lang=ar) |

## Screenshots

### Landing & Interactive Preview
![Basewalk landing page with command-bar repository input and interactive code specimen](docs/screenshots/home.png)

### Guided Codebase Walkthrough (English)
![Basewalk English walkthrough showing the Cartographic Trail, verified line citations, and syntax-highlighted code inspector](docs/screenshots/walkthrough-en.png)

### Guided Codebase Walkthrough (Arabic RTL)
![Basewalk Arabic RTL walkthrough with mirrored Cartographic Trail, Arabic typography, and verified code inspector](docs/screenshots/walkthrough-ar.png)

## Core Capabilities

- **Three Audience Modes (English & Arabic RTL):** Switch between Beginner, Developer, and Founder perspectives—starting with the mental model and user journey before diving into source code.
- **Zero-Hallucination Grounded Citations:** Every cited file path and line range is verified deterministically against the real repository archive before rendering.
- **Cartographic Trail & Keyboard Navigation:** Track reading progress across walkthrough steps with `J`/`K`, `1`–`4`, `/`, `?`, and `Esc` shortcuts plus `Recent Walks`.
- **Interactive File Tree & Clickable Architecture Graph:** Inspect repository files in the right rail or click Mermaid diagram nodes to jump straight to matching source files.
- **Git History Storyteller:** Groups commit logs and releases into chronological eras anchored to verified commit SHAs and dates.
- **Grounded Code Chat:** Searches and reads repository files on demand via tool calling (`search_code`, `read_file_range`) with clickable inline citations.
- **Auto Local Setup, `ONBOARDING.md` Export & Live SVG Badge:** Generates verified environment setup instructions, localized `ONBOARDING.md` exports (EN & AR), and an embeddable README badge.

## Monorepo Layout

- `apps/web` — Next.js 15 (App Router) frontend, streaming API routes, file inspector, OpenGraph image routes, and dynamic SVG README badge
- `apps/worker` — BullMQ background worker for long-running repository analysis
- `packages/core` — GitHub tarball fetcher, multi-language file ranker, deterministic repo fact & import-graph parsers, multi-provider AI failover router, citation verifier, and `ONBOARDING.md` exporter
- `packages/db` — Supabase PostgreSQL schema, migrations (`0001`–`0005`), and Commit-SHA cache helpers

## Quick Start (Local Development)

```bash
cp .env.example apps/web/.env.local
# Add at least one free AI key (GEMINI_API_KEY, GROQ_API_KEY, NVIDIA_API_KEY, SAMBANOVA_API_KEY, or OPENROUTER_API_KEY)
npm install
npm run dev
```

Open `http://localhost:3000` and paste any public GitHub repository (`owner/repo` or full URL).

## $0 Free-Tier Production Stack

Basewalk is engineered to launch and run on a **$0/month** stack:

1. **Multi-Provider Free AI Auto-Failover:** Configure any combination of `GEMINI_API_KEY` (or comma-separated `GEMINI_API_KEYS`), `GROQ_API_KEY`, `NVIDIA_API_KEY`, `SAMBANOVA_API_KEY`, `COHERE_API_KEY`, and `OPENROUTER_API_KEY`. On `429`, `402`, or `5xx` errors, Basewalk automatically fails over to the next provider with a cooldown circuit breaker.
2. **Free GitHub Token (`GITHUB_TOKEN`):** Generate a free Personal Access Token in GitHub Settings to raise public repo API limits from 60 req/hr to 5,000 req/hr.
3. **Supabase Free Tier:** Run migrations `0001_init.sql` through `0005_file_tree_and_rls_hardening.sql` in `packages/db/supabase/migrations/` to enable Commit-SHA caching for walkthroughs, file trees, and Git history.
4. **Upstash Redis Free Tier (Optional):** Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for distributed rate limiting across Vercel Serverless instances (automatically falls back to an in-memory sliding-window limiter when unset).
5. **Vercel Hobby Deploy:** Import the repository in Vercel with Root Directory `apps/web`, set `NEXT_PUBLIC_APP_URL` to your production URL, and add your environment variables.

## Embed a README Badge

Add a live Basewalk badge to any public GitHub repository's `README.md`:

```markdown
[![Walk on Basewalk](https://basewalk-mauve.vercel.app/api/badge/owner/repo)](https://basewalk-mauve.vercel.app/owner/repo)
```

Optional query params: `?theme=light` or `?lang=ar`.

## Verification Commands

```bash
npm test
npm run typecheck
npm run build
```

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, testing requirements, and guidelines.

## License

MIT — see [LICENSE](LICENSE) for details.
