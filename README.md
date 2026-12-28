# Stori

Stori is a vertical AI studio for writers and indie producers. It covers manuscripts, screenplays, series bibles and SAG-AFTRA production planning. It also includes **Showrunner**, an AI agent that researches, drafts and analyzes your project. Showrunner never changes your project until you approve.

**Launching it?** Start with [`docs/plan/README.md`](docs/plan/README.md), then [`docs/plan/LAUNCH_CHECKLIST.md`](docs/plan/LAUNCH_CHECKLIST.md).

Plans: Free, Pro $19/month, Studio $49/month. Limits live in `src/lib/plans.ts`.

## How it's built (plain English)

```
Browser (React app in src/)
   │  sign-in token kept in memory; refresh cookie is httpOnly
   ▼
Express API (server/app.ts) ──► Supabase ......... accounts, saved projects, usage, agent logs
   │                        ──► Vercel AI Gateway  one key for Claude / GPT / Gemini, with fallbacks
   │                        ──► Agent37 sandbox .. a private cloud computer per user for manuscript analysis
   │
   ├─ Showrunner agent (server/agent/) plan → use a tool → read the result → repeat (max 6 steps)
   ├─ Workspace (server/workspace/)   private file storage, version history, saved documents, activity log
   ├─ Guided workflow (src/lib/workflow.ts) step-by-step path per format, each step linked to its guide
   ├─ Resources library (knowledge/resources/) 24 articles, templates and docs with official sources
   └─ Usage meter (server/usage.ts) daily AI-action limits per plan
```

| Folder | What lives there |
|---|---|
| `src/` | The website and studio you see (React + Tailwind) |
| `server/app.ts` | Every `/api/...` route |
| `server/agent/` | Showrunner: `showrunner.ts` is the loop, `tools.ts` holds the 17 tools it can use |
| `server/workspace/` | Files, version history, documents and the activity log |
| `src/lib/workflow.ts` | The guided workflow: steps, what "done" means, which guide to follow |
| `server/ai/llm.ts` | The one place that calls AI models (Gateway first, Gemini as backup) |
| `server/auth.ts` | Sign-up and sign-in (Supabase Auth, or a local mode for testing) |
| `server/sandbox/` | Agent37 sandbox plus the analysis script it runs |
| `knowledge/resources/` | The library as Markdown files. Add a `.md` file and it appears on `/resources` |
| `agents/` | Specialist writer/producer agents (instructions and skills) |
| `supabase/migrations/` | Database tables and security rules |
| `server/billing/` | Stripe subscriptions and the webhook |
| `skills/` | One-click playbooks. Add a folder with a `SKILL.md` to add one |
| `tests/` | `npm test` checks the API with a fake AI, Stripe and database |
| `api/index.ts` | Entry point Vercel runs for the API |

Every outside service is optional. Without one, Stori falls back to a local mode, so the app always runs.

## Run it on your computer

```bash
bun install
```

```bash
cp .env.example .env
```

```bash
bun run dev
```

Open http://localhost:3000. Add keys to `.env` one at a time. `/api/health` shows which services are connected.

## Go live

Full steps are in [`knowledge/resources/docs/deployment-guide.md`](knowledge/resources/docs/deployment-guide.md), which is also shown in the app at `/resources/deployment-guide`. In short:

1. Create a Supabase project and paste `supabase/schema.sql` into its SQL editor (it is both migrations combined).
2. Import the repo into Vercel and add the variables from `.env.example`.
3. Optionally add `AGENT37_API_KEY` so each user gets their own analysis sandbox.
