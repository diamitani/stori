/**
 * Stori API (Express). Used by server.ts locally and by api/index.ts on Vercel.
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import type { AgentChatMessage, ResourceKind, StoryProject, UserAccount } from '../src/types/stori.ts';
import { runShowrunner } from './agent/showrunner.ts';
import { getAiProviderStatus } from './ai/llm.ts';
import { adminOverview, deleteAccount, exportAccount } from './account.ts';
import { BillingError, billingEnabled, createCheckout, createPortal, handleWebhook } from './billing/stripe.ts';
import { listSkills } from './skills/registry.ts';
import {
  accountsAvailable,
  authMode,
  refreshSession,
  requestPasswordReset,
  signIn,
  signOut,
  signUp,
  updateUserProfile,
  verifyAccessToken,
  type AuthResult,
} from './auth.ts';
import { getResource, listResources, searchResources } from './resources/library.ts';
import { getComposioStatus } from './rostr/composio.ts';
import { buildRostrStudioZipBuffer } from './rostr/packager.ts';
import { discoverAllRostrAgents, loadSagAftraRepository } from './rostr/registry.ts';
import {
  classifySagAftraTier,
  resolveStagedApproval,
  runChapterDraftTool,
  runCharacterEnsembleTool,
  runEditorialCoverArtTool,
  runProductionPacketTool,
  runScreenplaySceneTool,
  runSeriesBibleTool,
  runStoryArchitectureTool,
} from './rostr/runtime.ts';
import { analyzeProjectInSandbox, getSandboxStatus } from './sandbox/agent37.ts';
import {
  deleteUserProject,
  isSupabaseConfigured,
  listUserProjects,
  saveNewsletterSubscriber,
  saveStudioInquiry,
  upsertUserProject,
} from './supabase.ts';
import {
  ASSET_KINDS,
  WorkspaceError,
  assetDownloadUrl,
  completeUpload,
  createDocument,
  createUploadTicket,
  createVersion,
  deleteAsset,
  deleteDocument,
  deleteProjectWorkspace,
  getVersionPayload,
  listActivity,
  listAssets,
  listDocuments,
  listVersions,
  logActivity,
  maybeAutosave,
  readLocalDownload,
  storageSnapshot,
  storeLocalUpload,
  updateDocument,
  workspaceMode,
} from './workspace/store.ts';
import {
  QuotaExceededError,
  assertQuota,
  burstLimited,
  getUsage,
  identityFor,
  recordUsage,
} from './usage.ts';

type AuthedRequest = Request & { user?: UserAccount | null };

const REFRESH_COOKIE = 'stori_rt';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function setRefreshCookie(res: Response, token: string | null) {
  const secure = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const parts = [
    `${REFRESH_COOKIE}=${token ? encodeURIComponent(token) : ''}`,
    'Path=/api/auth',
    'HttpOnly',
    'SameSite=Lax',
    token ? `Max-Age=${30 * 24 * 60 * 60}` : 'Max-Age=0',
  ];
  if (secure) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

/** Sends user + short-lived access token to the browser; refresh token stays in an httpOnly cookie. */
function sendAuth(res: Response, result: AuthResult, status = 200) {
  if (result.session) setRefreshCookie(res, result.session.refreshToken);
  res.status(status).json({
    user: result.user,
    token: result.session?.accessToken || null,
    expiresAt: result.session?.expiresAt || null,
    needsEmailConfirmation: Boolean(result.needsEmailConfirmation),
  });
}

function bearer(req: Request): string | null {
  const h = req.headers.authorization;
  return h && h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error && err.message ? err.message : fallback;
}

function siteUrl(req: Request) {
  return process.env.APP_URL && /^https?:\/\//.test(process.env.APP_URL)
    ? process.env.APP_URL.replace(/\/$/, '')
    : `${req.protocol}://${req.get('host')}`;
}

/**
 * Meters an AI endpoint: burst limit, daily plan quota, then records usage on success.
 * The handler returns the JSON body; units defaults to 1.
 */
function metered(kind: string, handler: (req: AuthedRequest) => Promise<{ body: unknown; units?: number }>) {
  return async (req: AuthedRequest, res: Response) => {
    const id = identityFor(req, req.user || null);
    if (burstLimited(`${kind}:${id.userId || id.ipHash}`, 20)) {
      res.status(429).json({ error: 'Too many requests — give it a few seconds and try again.' });
      return;
    }
    try {
      await assertQuota(id);
      const { body, units } = await handler(req);
      const usage = await recordUsage(id, { kind, units });
      res.setHeader('X-Stori-AI-Remaining', String(usage.remaining));
      res.json(body);
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        res.status(429).json({ error: err.message, usage: err.usage });
        return;
      }
      const status = (err as { status?: number }).status || 500;
      res.status(status).json({ error: errorMessage(err, 'Something went wrong. Please try again.') });
    }
  };
}

class BadRequest extends Error {
  status = 400;
}

function sendError(res: Response, err: unknown, fallback: string) {
  if (err instanceof BillingError) return void res.status(err.status).json({ error: err.message });
  const status = err instanceof WorkspaceError ? err.status : (err as { status?: number }).status || 500;
  if (status >= 500 && !(err instanceof WorkspaceError)) console.error(`[api] ${fallback}`, err);
  res.status(status).json({ error: status >= 500 && !(err instanceof WorkspaceError) ? fallback : errorMessage(err, fallback) });
}

function contentDisposition(fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');

  // Local-development file transfer (Supabase Storage handles this in production).
  // Registered before the JSON parser so uploaded .json files arrive as raw bytes.
  app.put(
    '/api/workspace/local-upload',
    express.raw({ type: () => true, limit: '15mb' }),
    (req: Request, res: Response) => {
      try {
        if (workspaceMode() !== 'local') throw new WorkspaceError('Not available.', 404);
        storeLocalUpload(String(req.query.ticket || ''), Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
        res.json({ ok: true });
      } catch (err) {
        sendError(res, err, 'Upload failed.');
      }
    }
  );
  app.get('/api/workspace/local-download', (req: Request, res: Response) => {
    try {
      if (workspaceMode() !== 'local') throw new WorkspaceError('Not available.', 404);
      const file = readLocalDownload(String(req.query.ticket || ''));
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Content-Disposition', contentDisposition(file.fileName));
      res.send(file.buffer);
    } catch (err) {
      sendError(res, err, 'Download failed.');
    }
  });

  // Stripe signs the exact bytes it sends, so this must also come before the JSON parser.
  app.post('/api/billing/webhook', express.raw({ type: () => true, limit: '1mb' }), async (req: Request, res: Response) => {
    try {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''));
      res.json(await handleWebhook(body, String(req.headers['stripe-signature'] || '')));
    } catch (err) {
      const status = (err as { status?: number }).status || 500;
      if (status >= 500) console.error('[billing] webhook failed', err);
      res.status(status).json({ error: status < 500 ? errorMessage(err, 'Bad request.') : 'Webhook failed.' });
    }
  });

  app.use(express.json({ limit: '5mb' }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Resolve the signed-in user (if any) once per request.
  app.use('/api', async (req: AuthedRequest, _res: Response, next: NextFunction) => {
    try {
      req.user = await verifyAccessToken(bearer(req));
    } catch {
      req.user = null;
    }
    next();
  });

  const requireUser = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    next();
  };

  // ------------------------------------------------------------------ platform
  /** What the website should show. Contains no secrets. */
  app.get('/api/config', (_req, res) => {
    res.json({
      accounts: accountsAvailable(),
      billing: billingEnabled(),
      // Forms are offered only when what people type will actually be kept.
      forms: isSupabaseConfigured() || !process.env.VERCEL,
      supportEmail: process.env.SUPPORT_EMAIL || null,
    });
  });

  app.get('/api/health', async (_req, res) => {
    res.json({
      ok: true,
      storage: isSupabaseConfigured() ? 'supabase' : 'workspace',
      files: workspaceMode(),
      auth: authMode(),
      ai: await getAiProviderStatus(),
      accounts: accountsAvailable(),
      billing: billingEnabled(),
      sandbox: getSandboxStatus(),
      integrations: getComposioStatus(),
    });
  });

  app.get('/api/usage', async (req: AuthedRequest, res) => {
    res.json(await getUsage(identityFor(req, req.user || null)));
  });

  // ------------------------------------------------------------------ auth
  const closed = (ok: () => boolean, message: string) => (_req: Request, res: Response, next: NextFunction) => {
    if (ok()) return next();
    res.status(503).json({ error: message });
  };
  app.use(
    ['/api/auth/signup', '/api/auth/signin'],
    closed(accountsAvailable, 'Accounts are not open yet. Your work is saved in this browser; export a backup to keep it safe.')
  );
  app.use(
    '/api/marketing',
    closed(() => isSupabaseConfigured() || !process.env.VERCEL, 'This form is not open yet.')
  );

  app.post('/api/auth/signup', async (req, res) => {
    if (burstLimited(`signup:${req.ip}`, 5)) {
      res.status(429).json({ error: 'Too many sign-up attempts. Try again in a minute.' });
      return;
    }
    try {
      const { name, email, password, role } = req.body || {};
      const result = await signUp({
        name: String(name || ''),
        email: String(email || ''),
        password: String(password || ''),
        role: role ? String(role) : undefined,
        redirectTo: siteUrl(req),
      });
      sendAuth(res, result, 201);
    } catch (err) {
      res.status(400).json({ error: errorMessage(err, 'Unable to create account.') });
    }
  });

  app.post('/api/auth/signin', async (req, res) => {
    if (burstLimited(`signin:${req.ip}`, 10)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Try again in a minute.' });
      return;
    }
    try {
      const { email, password } = req.body || {};
      sendAuth(res, await signIn({ email: String(email || ''), password: String(password || '') }));
    } catch (err) {
      res.status(401).json({ error: errorMessage(err, 'Invalid email or password.') });
    }
  });

  app.post('/api/auth/refresh', async (req, res) => {
    const refreshToken = readCookie(req, REFRESH_COOKIE);
    // No cookie means a guest: answer quietly instead of with an error.
    if (!refreshToken) return void res.status(204).end();
    try {
      sendAuth(res, await refreshSession(refreshToken));
    } catch (err) {
      setRefreshCookie(res, null);
      res.status(401).json({ error: errorMessage(err, 'Session expired.') });
    }
  });

  app.post('/api/auth/signout', async (req, res) => {
    await signOut({ accessToken: bearer(req), refreshToken: readCookie(req, REFRESH_COOKIE) }).catch(() => undefined);
    setRefreshCookie(res, null);
    res.json({ ok: true });
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    const email = String(req.body?.email || '').trim();
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (burstLimited(`reset:${req.ip}`, 3)) {
      res.status(429).json({ error: 'Please wait a minute before requesting another reset email.' });
      return;
    }
    try {
      await requestPasswordReset(email, siteUrl(req));
      res.json({ ok: true, message: 'If an account exists for that email, a reset link is on its way.' });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err, 'Unable to send reset email.') });
    }
  });

  app.get('/api/auth/me', requireUser, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  app.patch('/api/auth/me', requireUser, async (req: AuthedRequest, res) => {
    try {
      const user = await updateUserProfile(req.user!.id, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        role: typeof req.body?.role === 'string' ? req.body.role : undefined,
      });
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: errorMessage(err, 'Profile update failed.') });
    }
  });

  // ------------------------------------------------------------------ projects
  app.get('/api/projects', requireUser, async (req: AuthedRequest, res) => {
    try {
      res.json({ projects: await listUserProjects(req.user!.id) });
    } catch {
      res.status(500).json({ error: 'Could not load stories.' });
    }
  });

  app.put('/api/projects/:id', requireUser, async (req: AuthedRequest, res) => {
    const project = req.body?.project as StoryProject | undefined;
    if (!project || !project.id || project.id !== req.params.id) {
      res.status(400).json({ error: 'Invalid story payload.' });
      return;
    }
    try {
      const saved = await upsertUserProject(req.user!.id, project);
      await maybeAutosave(req.user!.id, saved);
      res.json({ project: saved });
    } catch (err) {
      res.status(502).json({ error: errorMessage(err, 'Could not save story.') });
    }
  });

  app.delete('/api/projects/:id', requireUser, async (req: AuthedRequest, res) => {
    try {
      await deleteUserProject(req.user!.id, String(req.params.id));
      await deleteProjectWorkspace(req.user!.id, String(req.params.id)).catch((err) =>
        console.error('[projects] workspace cleanup failed:', err)
      );
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Could not delete story.' });
    }
  });

  // ------------------------------------------------------------------ billing, account, owner
  app.post('/api/billing/checkout', requireUser, async (req: AuthedRequest, res) => {
    if (burstLimited(`billing:${req.user!.id}`, 10)) return void res.status(429).json({ error: 'Please try again in a minute.' });
    try {
      res.json({ url: await createCheckout(req.user!, String(req.body?.plan || ''), siteUrl(req)) });
    } catch (err) {
      sendError(res, err, 'Could not start checkout. Please try again.');
    }
  });

  app.post('/api/billing/portal', requireUser, async (req: AuthedRequest, res) => {
    try {
      res.json({ url: await createPortal(req.user!, siteUrl(req)) });
    } catch (err) {
      sendError(res, err, 'Could not open billing. Please try again.');
    }
  });

  app.get('/api/account/overview', requireUser, async (req: AuthedRequest, res) => {
    try {
      const user = req.user!;
      res.json({
        usage: await getUsage(identityFor(req, user)),
        storage: await storageSnapshot(user.id, user.plan || 'free'),
      });
    } catch (err) {
      sendError(res, err, 'Could not load your account.');
    }
  });

  app.get('/api/account/export', requireUser, async (req: AuthedRequest, res) => {
    try {
      res.setHeader('Content-Disposition', 'attachment; filename="stori-account-export.json"');
      res.json(await exportAccount(req.user!));
    } catch (err) {
      sendError(res, err, 'Could not export your data.');
    }
  });

  app.delete('/api/account', requireUser, async (req: AuthedRequest, res) => {
    if (String(req.body?.confirmEmail || '').trim().toLowerCase() !== req.user!.email.toLowerCase()) {
      return void res.status(400).json({ error: 'Type your account email exactly to confirm.' });
    }
    try {
      await deleteAccount(req.user!);
      setRefreshCookie(res, null);
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 'Could not delete the account. Nothing was lost; please try again.');
    }
  });

  app.get('/api/admin/overview', requireUser, async (req: AuthedRequest, res) => {
    if (!req.user!.isAdmin) return void res.status(404).json({ error: 'Not found.' });
    try {
      res.json(await adminOverview());
    } catch (err) {
      sendError(res, err, 'Could not load the owner dashboard.');
    }
  });

  // ------------------------------------------------------------------ skills
  app.get('/api/skills', (_req, res) => {
    res.json({ skills: listSkills().map(({ instructions: _hidden, ...s }) => s) });
  });

  // ------------------------------------------------------------------ resources
  app.get('/api/resources', (req, res) => {
    const kind = ['article', 'template', 'doc'].includes(String(req.query.kind)) ? (req.query.kind as ResourceKind) : undefined;
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({ resources: listResources(kind) });
  });

  app.get('/api/resources/search', (req, res) => {
    const q = String(req.query.q || '').slice(0, 200);
    res.json({ hits: q ? searchResources(q, 8) : [] });
  });

  app.get('/api/resources/:slug', (req, res) => {
    const doc = getResource(String(req.params.slug));
    if (!doc) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({ resource: doc });
  });

  app.get('/api/resources/:slug/download', (req, res) => {
    const doc = getResource(String(req.params.slug));
    if (!doc) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${doc.slug}.md"`);
    res.send(`# ${doc.title}\n\n${doc.body}`);
  });

  // ------------------------------------------------------------------ Showrunner agent
  app.post('/api/agent/chat', async (req: AuthedRequest, res) => {
    const id = identityFor(req, req.user || null);
    if (burstLimited(`agent:${id.userId || id.ipHash}`, 12)) {
      res.status(429).json({ error: 'Too many messages at once — give it a few seconds.' });
      return;
    }
    const project = req.body?.project as StoryProject | undefined;
    const rawMessages = Array.isArray(req.body?.messages) ? (req.body.messages as AgentChatMessage[]) : [];
    const messages = rawMessages
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({ role: m.role, content: m.content.slice(0, 6000) }))
      .slice(-20);

    if (!project || !project.id || !messages.length || messages[messages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Send the project and at least one message.' });
      return;
    }

    try {
      const before = await assertQuota(id);
      const result = await runShowrunner({
        messages,
        project,
        userId: req.user?.id || null,
        writerName: req.user?.name || null,
        remainingActions: before.remaining,
      });
      const usage = await recordUsage(id, {
        kind: 'agent_run',
        units: result.actionUnits,
        model: result.model.model,
        inputTokens: result.model.inputTokens,
        outputTokens: result.model.outputTokens,
      });
      const { actionUnits: _u, ...reply } = result;
      res.json({ ...reply, usage });
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        res.status(429).json({ error: err.message, usage: err.usage });
        return;
      }
      res.status(500).json({ error: errorMessage(err, 'Showrunner could not finish that request.') });
    }
  });

  app.post('/api/studio/analytics', async (req: AuthedRequest, res) => {
    const project = req.body?.project as StoryProject | undefined;
    if (!project?.id) {
      res.status(400).json({ error: 'Story project is required.' });
      return;
    }
    try {
      res.json(await analyzeProjectInSandbox(project, req.user?.id || null));
    } catch (err) {
      res.status(500).json({ error: errorMessage(err, 'Analytics failed.') });
    }
  });

  // ------------------------------------------------------------------ SAG-AFTRA reference
  app.get('/api/sag-aftra/repository', (_req, res) => {
    try {
      res.json(loadSagAftraRepository());
    } catch {
      res.status(500).json({ error: 'Unable to load SAG-AFTRA reference library.' });
    }
  });

  app.post('/api/sag-aftra/classify', (req, res) => {
    try {
      const b = req.body || {};
      res.json(
        classifySagAftraTier({
          totalBudget: Number(b.totalBudget) || 0,
          estimatedRuntimeMinutes: Number(b.estimatedRuntimeMinutes) || 90,
          distributionType: b.distributionType === 'new-media' ? 'new-media' : 'theatrical',
          shootDays: Number(b.shootDays) || 12,
          principalCastCount: Number(b.principalCastCount) || 4,
        })
      );
    } catch {
      res.status(400).json({ error: 'Unable to estimate SAG-AFTRA production tier.' });
    }
  });

  // ------------------------------------------------------------------ specialist endpoints (metered)
  app.get('/api/studio/team', (_req, res) => {
    try {
      res.json({
        specialists: discoverAllRostrAgents().map((a) => ({
          slug: a.manifest.slug,
          name: a.manifest.name,
          role: a.manifest.role,
          description: a.manifest.description,
          requiresReviewSteps: a.manifest.tools.filter((t) => t.requiresApproval).map((t) => t.description),
          validated: a.validation.valid,
        })),
      });
    } catch {
      res.status(500).json({ error: 'Unable to load creative team.' });
    }
  });

  app.post(
    '/api/studio/architecture',
    metered('story_architecture', async (req) => {
      const { premise, genre, tone, primaryFormat } = req.body || {};
      if (!premise || String(premise).trim().length < 5) throw new BadRequest('Please share a brief story idea first.');
      return {
        body: await runStoryArchitectureTool({
          premise: String(premise).slice(0, 2000),
          genre: String(genre || 'Literary Drama').slice(0, 80),
          tone: String(tone || 'Atmospheric & Emotional').slice(0, 80),
          primaryFormat: String(primaryFormat || 'manuscript').slice(0, 40),
          userId: req.user?.id,
        }),
      };
    })
  );

  app.post(
    '/api/studio/characters',
    metered('character_ensemble', async (req) => {
      const project = req.body?.project;
      if (!project?.premise) throw new BadRequest('Story premise is required to build a cast.');
      return { body: { characters: await runCharacterEnsembleTool({ project, userId: req.user?.id }) } };
    })
  );

  app.post(
    '/api/studio/series-bible',
    metered('series_bible', async (req) => {
      const project = req.body?.project;
      if (!project?.premise) throw new BadRequest('Story details are required to build a series bible.');
      return { body: { seriesBible: await runSeriesBibleTool({ project, userId: req.user?.id }) } };
    })
  );

  app.post(
    '/api/studio/cover-art',
    metered('cover_art', async (req) => {
      const { title, genre, tone, logline, artDirectionPrompt, palette } = req.body || {};
      return {
        body: await runEditorialCoverArtTool({
          title: String(title || 'Untitled Story').slice(0, 120),
          genre: String(genre || 'Literary Fiction').slice(0, 80),
          tone: String(tone || 'Atmospheric').slice(0, 80),
          logline: String(logline || '').slice(0, 500),
          artDirectionPrompt: String(artDirectionPrompt || '').slice(0, 400),
          palette: String(palette || 'parchment-indigo'),
          userId: req.user?.id,
        }),
      };
    })
  );

  app.post(
    '/api/studio/chapters/draft',
    metered('chapter_draft', async (req) => {
      const { project, chapterNumber, beatHint, revisionNotes, requireApproval } = req.body || {};
      if (!project) throw new BadRequest('Story project is required.');
      return {
        body: await runChapterDraftTool({
          project,
          chapterNumber: Math.max(1, Number(chapterNumber) || 1),
          beatHint: beatHint ? String(beatHint).slice(0, 400) : undefined,
          revisionNotes: revisionNotes ? String(revisionNotes).slice(0, 600) : undefined,
          requireApproval: requireApproval !== false,
          userId: req.user?.id,
        }),
      };
    })
  );

  app.post(
    '/api/studio/scenes/draft',
    metered('scene_draft', async (req) => {
      const { project, sceneNumber, sceneGoal, revisionNotes, requireApproval } = req.body || {};
      if (!project) throw new BadRequest('Story project is required.');
      return {
        body: await runScreenplaySceneTool({
          project,
          sceneNumber: Math.max(1, Number(sceneNumber) || 1),
          sceneGoal: sceneGoal ? String(sceneGoal).slice(0, 400) : undefined,
          revisionNotes: revisionNotes ? String(revisionNotes).slice(0, 600) : undefined,
          requireApproval: requireApproval !== false,
          userId: req.user?.id,
        }),
      };
    })
  );

  app.post(
    '/api/studio/production-plan',
    metered('production_plan', async (req) => {
      const { project, revisionNotes, requireApproval } = req.body || {};
      if (!project) throw new BadRequest('Story project is required.');
      return {
        body: await runProductionPacketTool({
          project,
          revisionNotes: revisionNotes ? String(revisionNotes).slice(0, 600) : undefined,
          requireApproval: requireApproval !== false,
          userId: req.user?.id,
        }),
      };
    })
  );

  app.post('/api/studio/approvals/:approvalId/confirm', async (req: AuthedRequest, res) => {
    const item = resolveStagedApproval(String(req.params.approvalId || ''));
    // Audit trail: record who approved which AI draft, and when.
    const projectId = String(req.body?.projectId || '');
    if (req.user && /^[A-Za-z0-9_\-]{1,120}$/.test(projectId)) {
      await logActivity(req.user.id, projectId, 'draft.approved', {
        approvalId: String(req.params.approvalId || '').slice(0, 40),
        tool: String(req.body?.toolName || item?.toolName || '').slice(0, 60),
      });
    }
    res.json(item ? { approved: true, item } : { approved: true });
  });

  app.get('/api/studio/package.zip', async (_req, res) => {
    try {
      const buffer = await buildRostrStudioZipBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="stori-studio-pack.zip"');
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Could not package studio archive.' });
    }
  });

  // ------------------------------------------------------------------ marketing forms
  app.post('/api/marketing/newsletter', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (burstLimited(`newsletter:${req.ip}`, 5)) {
      res.status(429).json({ error: 'Please try again in a minute.' });
      return;
    }
    try {
      const { alreadySubscribed } = await saveNewsletterSubscriber(email);
      res.json({
        ok: true,
        message: alreadySubscribed
          ? 'You are already subscribed to the Stori Editorial Dispatch.'
          : 'You are on the Stori Editorial Dispatch list.',
      });
    } catch {
      res.status(500).json({ error: 'Unable to save subscription right now.' });
    }
  });

  app.post('/api/marketing/contact', async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const projectType = String(req.body?.projectType || 'Novel or Book').trim();
    const message = String(req.body?.message || '').trim();
    if (name.length < 2) return void res.status(400).json({ error: 'Please enter your name.' });
    if (!EMAIL_RE.test(email)) return void res.status(400).json({ error: 'Please enter a valid email address.' });
    if (message.length < 10) {
      return void res.status(400).json({ error: 'Tell us a little bit about your project (at least 10 characters).' });
    }
    if (burstLimited(`contact:${req.ip}`, 5)) return void res.status(429).json({ error: 'Please try again in a minute.' });
    try {
      const inquiry = await saveStudioInquiry({ name, email, projectType, message });
      res.status(201).json({
        ok: true,
        referenceId: inquiry.id,
        message: `Thank you, ${inquiry.name}. Your studio inquiry (${inquiry.id}) has been received.`,
      });
    } catch {
      res.status(500).json({ error: 'Unable to submit your inquiry right now.' });
    }
  });

  // ------------------------------------------------------------------ workspace
  // Everything a signed-in writer keeps with a project: files, versions, documents, activity.
  const wsLimit = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (burstLimited(`ws:${req.user!.id}`, 90)) {
      res.status(429).json({ error: 'Too many requests. Give it a few seconds and try again.' });
      return;
    }
    next();
  };
  const pid = (req: Request) => String(req.params.id);

  app.get('/api/projects/:id/workspace', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.id;
      const [storage, assets, versions, documents, activity] = await Promise.all([
        storageSnapshot(uid, req.user!.plan || 'free'),
        listAssets(uid, pid(req)),
        listVersions(uid, pid(req)),
        listDocuments(uid, pid(req)),
        listActivity(uid, pid(req), 25),
      ]);
      res.json({ mode: workspaceMode(), storage, assets, versions, documents, activity });
    } catch (err) {
      sendError(res, err, 'Could not load your workspace.');
    }
  });

  // Files: 1) ask for an upload link, 2) the browser uploads directly, 3) confirm.
  app.post('/api/projects/:id/assets/upload-url', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      const b = req.body || {};
      res.json(
        await createUploadTicket({
          userId: req.user!.id,
          plan: req.user!.plan || 'free',
          projectId: pid(req),
          fileName: String(b.fileName || ''),
          mimeType: String(b.mimeType || ''),
          sizeBytes: Number(b.sizeBytes),
          kind: ASSET_KINDS.includes(b.kind) ? b.kind : 'other',
        })
      );
    } catch (err) {
      sendError(res, err, 'Could not prepare the upload.');
    }
  });

  app.post('/api/projects/:id/assets', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      const asset = await completeUpload({
        userId: req.user!.id,
        plan: req.user!.plan || 'free',
        ticket: String(req.body?.ticket || ''),
        notes: req.body?.notes,
      });
      if (asset.projectId !== pid(req)) throw new WorkspaceError('Upload link does not match this project.', 400);
      res.status(201).json({ asset });
    } catch (err) {
      sendError(res, err, 'Could not save the file.');
    }
  });

  app.get('/api/assets/:assetId/download-url', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      res.json({ url: await assetDownloadUrl(req.user!.id, String(req.params.assetId)) });
    } catch (err) {
      sendError(res, err, 'Could not prepare the download.');
    }
  });

  app.delete('/api/assets/:assetId', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      await deleteAsset(req.user!.id, String(req.params.assetId));
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 'Could not delete the file.');
    }
  });

  // Version history
  app.get('/api/projects/:id/versions', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      res.json({ versions: await listVersions(req.user!.id, pid(req)) });
    } catch (err) {
      sendError(res, err, 'Could not load version history.');
    }
  });

  app.post('/api/projects/:id/versions', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      const project = req.body?.project as StoryProject | undefined;
      if (!project || project.id !== pid(req)) throw new WorkspaceError('Invalid story payload.');
      const source = ['manual', 'agent', 'import'].includes(req.body?.source) ? req.body.source : 'manual';
      res.status(201).json({
        version: await createVersion({ userId: req.user!.id, project, source, label: req.body?.label }),
      });
    } catch (err) {
      sendError(res, err, 'Could not save a version.');
    }
  });

  app.post('/api/versions/:versionId/restore', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      const uid = req.user!.id;
      const { version, project } = await getVersionPayload(uid, String(req.params.versionId));
      // Safety net: snapshot the current state first, so a restore can always be undone.
      const current = req.body?.current as StoryProject | undefined;
      if (current && current.id === version.projectId) {
        await createVersion({ userId: uid, project: current, source: 'restore', label: 'Before restoring an earlier version' });
      }
      await logActivity(uid, version.projectId, 'version.restored', { versionId: version.id, label: version.label });
      res.json({ project: { ...project, updatedAt: new Date().toISOString() }, version });
    } catch (err) {
      sendError(res, err, 'Could not restore that version.');
    }
  });

  // Documents
  app.get('/api/projects/:id/documents', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      res.json({ documents: await listDocuments(req.user!.id, pid(req)) });
    } catch (err) {
      sendError(res, err, 'Could not load documents.');
    }
  });

  app.post('/api/projects/:id/documents', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      res.status(201).json({ document: await createDocument(req.user!.id, pid(req), req.body || {}) });
    } catch (err) {
      sendError(res, err, 'Could not save the document.');
    }
  });

  app.patch('/api/documents/:docId', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      res.json({ document: await updateDocument(req.user!.id, String(req.params.docId), req.body || {}) });
    } catch (err) {
      sendError(res, err, 'Could not update the document.');
    }
  });

  app.delete('/api/documents/:docId', requireUser, wsLimit, async (req: AuthedRequest, res) => {
    try {
      await deleteDocument(req.user!.id, String(req.params.docId));
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, 'Could not delete the document.');
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  return app;
}
