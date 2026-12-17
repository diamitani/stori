---
title: Deployment & Configuration Guide
category: Developer Docs
summary: Environment variables and step-by-step setup for Supabase (auth + database), Vercel AI Gateway (models), Agent37 (sandboxes) and Vercel hosting.
tags: deployment, configuration, supabase, vercel, ai gateway, agent37, environment variables
updated: 2026-12-16
---

Stori runs with **zero configuration** for local development (in-memory accounts, local analytics) as long as one AI provider key is present. Each service below upgrades a part of the platform.

## Environment variables

| Variable | Service | Purpose |
| --- | --- | --- |
| `AI_GATEWAY_API_KEY` | Vercel AI Gateway | Preferred model access (one key, many providers). On Vercel, `VERCEL_OIDC_TOKEN` also works. |
| `STORI_AI_MODEL` | Vercel AI Gateway | Primary model, e.g. `anthropic/claude-sonnet-5` |
| `STORI_AI_FALLBACK_MODELS` | Vercel AI Gateway | Comma-separated fallbacks, e.g. `openai/gpt-6-astra,google/gemini-3.1-pro-preview` |
| `GEMINI_API_KEY` | Google Gemini | Used only if no AI Gateway key is set |
| `SUPABASE_URL` | Supabase | `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Supabase | Public key used for sign-up/sign-in |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase | Server-only key for database writes. Never expose to the browser. |
| `AGENT37_API_KEY` | Agent37 | Per-user sandboxes for analytics and the agent workspace |
| `AGENT37_TEMPLATE` | Agent37 | Sandbox template (default `agent37-base`) |
| `SESSION_SECRET` | Stori | 32+ random characters; signs local-mode tokens and salts IP hashes |
| `APP_URL` | Stori | Public site URL (used in confirmation and reset email links) |

## 1. Supabase
1. Create a project at supabase.com.
2. Run both files in `supabase/migrations/`, in order (Supabase CLI `supabase db push`, or paste `supabase/schema.sql` into the SQL Editor):
   - `20261216000000_stori_platform.sql`: profiles (created automatically on sign-up), projects, usage events, agent run logs and marketing tables.
   - `20261217000000_stori_workspace.sql`: the private `stori-workspace` storage bucket and its access rules, files, version history, documents and the activity log.

   Every table has row-level security.
3. In **Authentication → URL Configuration**, set the Site URL to your `APP_URL`.
4. Decide on **email confirmation** (Authentication → Providers → Email). For production, configure a custom SMTP sender.
5. Copy the project URL, anon key and service role key into your environment.

To upgrade a user's plan: `update stori_profiles set plan = 'pro' where email = '...';` (or from a billing webhook).

## 2. Vercel AI Gateway
1. In the Vercel dashboard, open **AI Gateway** and create an API key.
2. Set `AI_GATEWAY_API_KEY`, and optionally `STORI_AI_MODEL` / `STORI_AI_FALLBACK_MODELS`.
3. Watch spend and latency per model in the AI Gateway dashboard.

## 3. Agent37
1. Create an API key in the Agent37 dashboard and fund the workspace wallet.
2. Set `AGENT37_API_KEY`. Each signed-in writer gets one sandbox on first use; it auto-sleeps after 10 idle minutes and its id is stored in `stori_profiles.sandbox_instance_id`.

## 4. Deploy to Vercel
The repo includes `vercel.json` and `api/index.ts`: the Vite frontend is served statically and every `/api/*` request runs the Express app as one serverless function (with the `agents/` and `knowledge/` folders bundled). Add the environment variables in **Project → Settings → Environment Variables**, then deploy.

## Local development
```bash
npm install
cp .env.example .env   # add at least one AI key
npm run dev            # http://localhost:3000
```
