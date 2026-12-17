---
title: API Reference
category: Developer Docs
summary: The Stori HTTP API — authentication, projects, the Showrunner agent, specialists, resources, usage and analytics endpoints.
tags: api, developer, endpoints, authentication, agent
updated: 2026-12-16
---

All endpoints are JSON over HTTPS under `/api`. Authenticated endpoints take `Authorization: Bearer <accessToken>`.

## Authentication
| Method & path | Body | Returns |
| --- | --- | --- |
| `POST /api/auth/signup` | `{ name, email, password, role? }` | `{ user, token, expiresAt, needsEmailConfirmation }` + refresh cookie |
| `POST /api/auth/signin` | `{ email, password }` | `{ user, token, expiresAt }` + refresh cookie |
| `POST /api/auth/refresh` | — (uses httpOnly cookie) | New `{ user, token, expiresAt }` |
| `POST /api/auth/signout` | — | `{ ok }`, clears cookie |
| `POST /api/auth/reset-password` | `{ email }` | `{ ok, message }` |
| `GET /api/auth/me` | — | `{ user }` |
| `PATCH /api/auth/me` | `{ name?, role? }` | `{ user }` |

Access tokens are short-lived; call `/api/auth/refresh` when you get a `401`.

## Projects (signed in)
| Method & path | Notes |
| --- | --- |
| `GET /api/projects` | List your stories |
| `PUT /api/projects/:id` | `{ project }` — create or update |
| `DELETE /api/projects/:id` | Delete (also removes its files, versions and documents) |

## Workspace (signed in)
| Method & path | Notes |
| --- | --- |
| `GET /api/projects/:id/workspace` | Files, versions, documents, recent activity and storage use in one call |
| `POST /api/projects/:id/assets/upload-url` | `{ fileName, mimeType, sizeBytes, kind }` → `{ ticket, uploadUrl, headers }`. PUT the file bytes to `uploadUrl` with `headers` |
| `POST /api/projects/:id/assets` | `{ ticket, notes? }`. Confirms the upload after the server checks the real size |
| `GET /api/assets/:id/download-url` | `{ url }`, a link valid for two minutes |
| `DELETE /api/assets/:id` | Delete a file |
| `GET` / `POST /api/projects/:id/versions` | List, or save `{ project, label }` as a version |
| `POST /api/versions/:id/restore` | `{ current }` → `{ project }`. Your current state is saved first |
| `GET` / `POST /api/projects/:id/documents` | List, or create `{ title, body, kind, status }` |
| `PATCH` / `DELETE /api/documents/:id` | Update or delete a document |

## Showrunner agent
`POST /api/agent/chat`

```json
{
  "project": { "...": "StoryProject" },
  "messages": [{ "role": "user", "content": "Score my logline" }]
}
```

Returns `AgentReply`: `reply` (Markdown), `steps[]` (tool, label, ok, summary, durationMs), `citations[]`, `proposals[]` (patches you may apply), `documents[]` (filled templates), `approvals[]` (staged drafts), `usage`, and `model` (provider, model, token counts).

## Specialists (metered)
`POST /api/studio/architecture` · `/characters` · `/series-bible` · `/cover-art` · `/chapters/draft` · `/scenes/draft` · `/production-plan` · `POST /api/studio/approvals/:id/confirm`

## Analytics
`POST /api/studio/analytics` with `{ project }` → `{ ranIn: "agent37" | "local", workspacePath?, analytics }`.

## Resources
| Method & path | Notes |
| --- | --- |
| `GET /api/resources?kind=article|template|doc` | List |
| `GET /api/resources/search?q=` | Ranked section hits |
| `GET /api/resources/:slug` | Full Markdown body + metadata |
| `GET /api/resources/:slug/download` | `.md` file download |

## Usage & health
- `GET /api/usage` → `{ plan, used, limit, remaining, resetsAt }`
- `GET /api/health` → storage, auth mode, AI provider, sandbox provider

## Errors
Errors return `{ "error": "message" }` with an HTTP status. `429` means a rate or plan limit; quota responses include a `usage` object.
