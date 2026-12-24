---
title: Showrunner Agent Guide
category: Product Docs
summary: What the Showrunner agent can do, the tools it uses, how proposals and approvals work, and prompts that get the best results.
tags: showrunner, agent, ai, tools, prompts
updated: 2026-12-16
---

**Showrunner** is Stori's AI development partner. It reads your current project, decides which tools it needs, uses them, and answers with specific, cited advice — or with drafts waiting for your approval.

## What it can do

| Ask for… | Tool it uses | What you get |
| --- | --- | --- |
| Craft, publishing, copyright, union or budgeting questions | `search_resources`, `read_resource` | An answer grounded in the Resources library, with citations |
| "Score my logline" | `critique_logline` | A 0–10 score, a check of each element, two rewrites (one-click apply) |
| A new outline from a premise | `generate_outline` | Title, logline, synopsis, themes, 6-beat outline — as a proposal |
| A cast | `generate_cast` | Four principal characters — as a proposal |
| A series bible | `generate_series_bible` | World, rules, locations, comps, season arc — as a proposal |
| "Draft chapter 3" | `draft_chapter` | A chapter in your review gate |
| "Write the scene where…" | `draft_scene` | A formatted screenplay scene in your review gate |
| SAG-AFTRA tier or cost questions | `classify_sag_aftra` | Deterministic agreement match + scale and P&H estimate |
| "What should I do next?" or feeling stuck | `get_workflow` | Your next open step in the guided workflow, why it matters and the guide to follow |
| Reviewing something you uploaded | `list_files`, `read_file` | Notes on your own manuscript or script file (.md, .txt, .fountain, .fdx, .csv, .json) |
| "Build my production plan" | `build_production_plan` | Full plan in your review gate |
| "Analyze my manuscript" | `analyze_manuscript` | Word counts, readability, dialogue share, repeated words, screenplay page estimate |
| "Fill the query letter template" | `fill_template` | A completed document with [PLACEHOLDERS] for anything it shouldn't invent |
| Questions about your own project | `read_project` | Answers that use your chapters, scenes, cast and outline |

Each reply shows the steps the agent took, so you can see exactly what it looked up or ran.

## Proposals vs. approvals
- **Proposals** (outline, cast, bible, logline rewrites) appear as cards under the reply. Click **Apply** to update your project, or ignore them.
- **Approvals** (chapters, scenes, production plans) go to the review gate at the top of the studio: approve, revise with notes, or discard.

Showrunner never edits your project on its own.

## Where analytics run
When you are signed in and the platform has an Agent37 sandbox configured, `analyze_manuscript` copies your project into **your own isolated sandbox** and runs the analysis there. It also leaves `manuscript.md`, `screenplay.fountain` and `bible.json` in that workspace. Guests and local installs run the same analysis on the Stori server.

## Prompts that work well
- "Read chapter 2 and tell me where the pacing drags. Be specific."
- "Score my logline, then rewrite it with more irony."
- "What SAG-AFTRA agreement fits a $250k theatrical feature with 5 principals over 15 days?"
- "Do I need performer consent for a voice clone in post? Cite your sources."
- "Fill the one-page pitch template for this project."
- "Draft chapter 4 focusing on the midpoint reversal."

## Limits
Each Showrunner turn costs **1 AI action**, plus 1 for each specialist tool it runs (up to 2 per turn). Reading resources, reading your project or files, checking the workflow, the SAG-AFTRA calculator and analytics are free. Documents Showrunner writes are saved to your Workspace automatically when you are signed in. See *Plans, Limits & Usage*.

## What it won't do
- Invent industry facts, rates, credits, agents or contacts. If it doesn't know, it says so and points you to the official source.
- Give legal, tax or financial advice. It gives general information and recommends a professional.
