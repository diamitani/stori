---
title: Security, Privacy & Your Data
category: Product Docs
summary: Who owns your work, where it is stored, how accounts and sessions are secured, how AI providers and sandboxes handle your text, and how to export or delete everything.
tags: security, privacy, data, ownership, ai, sandbox
updated: 2026-12-16
---

## You own your work
Everything you write in Stori — and the AI drafts you approve and edit — belongs to you. Stori does not claim rights in your stories. See *Copyright for Writers* for how US copyright treats AI-assisted work.

## Accounts and sessions
- Accounts use **Supabase Auth** (email + password with optional email confirmation and password reset). Passwords are hashed by Supabase; Stori never stores them.
- Your browser holds a **short-lived access token in memory** only. The long-lived **refresh token is an httpOnly, SameSite cookie** that page scripts cannot read.
- Sign-in, sign-up and reset endpoints are rate-limited.

## Where your projects live
- **Guests:** in your browser's local storage.
- **Signed in:** also in Stori's Postgres database (Supabase), in a table protected by row-level security so a user can only ever access their own rows.
- **Files** go in a private storage bucket. Every file sits in a folder named after your account, and storage rules only let that account read it. Downloads use links that expire after two minutes.
- **Version history** keeps up to 60 snapshots per project, saved every 30 minutes while you work and before any Showrunner change you apply. Restoring a version saves your current state first.
- **Activity log:** uploads, deletions, restores and approved AI drafts are recorded with a time, so you have an audit trail of how the work was made.

## AI providers
Generation requests go through **Vercel AI Gateway**, which routes to the configured model provider (with automatic fallback to a second provider if one is down). Stori sends only the context a task needs — for example, your outline and character notes when drafting a chapter. Stori itself never trains models on your work; check your configured model provider's data policy (AI Gateway lets you choose providers and models).

## Sandboxes
Code that analyzes your manuscript runs in **your own isolated Agent37 sandbox** — a separate Linux environment per account that sleeps when idle. Other users' code never runs in your sandbox, and analysis code never runs against your text on shared infrastructure when a sandbox is available.

## Human-in-the-loop by design
AI specialists and the Showrunner agent cannot change your project without your approval. Every agent turn is logged (tools used, sources cited, model and token counts) so behavior can be audited.

## Export and delete
- Export your full project as JSON at any time from the **Export** tab.
- Delete a story from the left rail; it is removed from your account storage.
- To delete your account and all associated data, contact us through the Studio Inquiry form.
