import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  authenticateUser,
  registerUser,
  updateUserProfile,
  verifyToken,
} from './server/auth.ts';
import { getComposioStatus } from './server/rostr/composio.ts';
import { buildRostrStudioZipBuffer } from './server/rostr/packager.ts';
import { discoverAllRostrAgents, loadSagAftraRepository } from './server/rostr/registry.ts';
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
} from './server/rostr/runtime.ts';
import {
  deleteUserProject,
  isSupabaseConfigured,
  listUserProjects,
  saveNewsletterSubscriber,
  saveStudioInquiry,
  upsertUserProject,
} from './server/supabase.ts';
import type { StoryProject, UserAccount } from './src/types/stori.ts';

const PORT = 3000;

function extractBearerUser(req: Request): UserAccount | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return verifyToken(token);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // --- Health & Studio Capabilities ---
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      storage: isSupabaseConfigured() ? 'supabase' : 'workspace',
      integrations: getComposioStatus(),
    });
  });

  // --- User Account Authentication (Server-Side Scrypt + Bearer Session) ---
  app.post('/api/auth/signup', (req: Request, res: Response) => {
    try {
      const { name, email, password, role } = req.body || {};
      const result = registerUser({
        name: String(name || ''),
        email: String(email || ''),
        password: String(password || ''),
        role: role ? String(role) : undefined,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create account.',
      });
    }
  });

  app.post('/api/auth/signin', (req: Request, res: Response) => {
    try {
      const { email, password } = req.body || {};
      const result = authenticateUser({
        email: String(email || ''),
        password: String(password || ''),
      });
      res.json(result);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid email or password.',
      });
    }
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = extractBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    res.json({ user });
  });

  app.patch('/api/auth/me', (req: Request, res: Response) => {
    const user = extractBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    try {
      const updated = updateUserProfile(user.id, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        role: typeof req.body?.role === 'string' ? req.body.role : undefined,
      });
      res.json({ user: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Profile update failed.' });
    }
  });

  // --- Account Project Sync (Supabase when configured, seamless mirror otherwise) ---
  app.get('/api/projects', async (req: Request, res: Response) => {
    const user = extractBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to access saved stories.' });
      return;
    }
    try {
      const projects = await listUserProjects(user.id);
      res.json({ projects });
    } catch {
      res.status(500).json({ error: 'Could not load stories.' });
    }
  });

  app.put('/api/projects/:id', async (req: Request, res: Response) => {
    const user = extractBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in to save stories.' });
      return;
    }
    const project = req.body?.project as StoryProject | undefined;
    if (!project || !project.id || project.id !== req.params.id) {
      res.status(400).json({ error: 'Invalid story payload.' });
      return;
    }
    try {
      const saved = await upsertUserProject(user.id, project);
      res.json({ project: saved });
    } catch {
      res.status(500).json({ error: 'Could not save story.' });
    }
  });

  app.delete('/api/projects/:id', async (req: Request, res: Response) => {
    const user = extractBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    try {
      await deleteUserProject(user.id, String(req.params.id));
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Could not delete story.' });
    }
  });

  // --- SAG-AFTRA Reference Knowledge Repository & Calculator ---
  app.get('/api/sag-aftra/repository', (_req: Request, res: Response) => {
    try {
      res.json(loadSagAftraRepository());
    } catch {
      res.status(500).json({ error: 'Unable to load SAG-AFTRA reference library.' });
    }
  });

  app.post('/api/sag-aftra/classify', (req: Request, res: Response) => {
    try {
      const {
        totalBudget,
        estimatedRuntimeMinutes,
        distributionType,
        shootDays,
        principalCastCount,
      } = req.body || {};
      const result = classifySagAftraTier({
        totalBudget: Number(totalBudget) || 0,
        estimatedRuntimeMinutes: Number(estimatedRuntimeMinutes) || 90,
        distributionType: distributionType === 'new-media' ? 'new-media' : 'theatrical',
        shootDays: Number(shootDays) || 12,
        principalCastCount: Number(principalCastCount) || 4,
      });
      res.json(result);
    } catch {
      res.status(400).json({ error: 'Unable to estimate SAG-AFTRA production tier.' });
    }
  });

  // --- Creative Team / ROSTR Multi-Agent Execution Endpoints ---
  app.get('/api/studio/team', (_req: Request, res: Response) => {
    try {
      const agents = discoverAllRostrAgents().map((a) => ({
        slug: a.manifest.slug,
        name: a.manifest.name,
        role: a.manifest.role,
        description: a.manifest.description,
        requiresReviewSteps: a.manifest.tools
          .filter((t) => t.requiresApproval)
          .map((t) => t.description),
        validated: a.validation.valid,
      }));
      res.json({ specialists: agents });
    } catch {
      res.status(500).json({ error: 'Unable to load creative team.' });
    }
  });

  app.post('/api/studio/architecture', async (req: Request, res: Response) => {
    try {
      const user = extractBearerUser(req);
      const { premise, genre, tone, primaryFormat } = req.body || {};
      if (!premise || String(premise).trim().length < 5) {
        res.status(400).json({ error: 'Please share a brief story idea first.' });
        return;
      }
      const data = await runStoryArchitectureTool({
        premise: String(premise).slice(0, 2000),
        genre: String(genre || 'Literary Drama').slice(0, 80),
        tone: String(tone || 'Atmospheric & Emotional').slice(0, 80),
        primaryFormat: String(primaryFormat || 'manuscript').slice(0, 40),
        userId: user?.id,
      });
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to generate story outline right now.',
      });
    }
  });

  app.post('/api/studio/characters', async (req: Request, res: Response) => {
    try {
      const user = extractBearerUser(req);
      const project = req.body?.project;
      if (!project || !project.premise) {
        res.status(400).json({ error: 'Story premise is required to build a cast.' });
        return;
      }
      const characters = await runCharacterEnsembleTool({ project, userId: user?.id });
      res.json({ characters });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to build character profiles right now.',
      });
    }
  });

  app.post('/api/studio/series-bible', async (req: Request, res: Response) => {
    try {
      const user = extractBearerUser(req);
      const project = req.body?.project;
      if (!project || !project.premise) {
        res.status(400).json({ error: 'Story details are required to build a series bible.' });
        return;
      }
      const seriesBible = await runSeriesBibleTool({ project, userId: user?.id });
      res.json({ seriesBible });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to compile series bible right now.',
      });
    }
  });

  app.post('/api/studio/cover-art', async (req: Request, res: Response) => {
    try {
      const user = extractBearerUser(req);
      const { title, genre, tone, logline, artDirectionPrompt, palette } = req.body || {};
      const result = await runEditorialCoverArtTool({
        title: String(title || 'Untitled Story').slice(0, 120),
        genre: String(genre || 'Literary Fiction').slice(0, 80),
        tone: String(tone || 'Atmospheric').slice(0, 80),
        logline: String(logline || '').slice(0, 500),
        artDirectionPrompt: String(artDirectionPrompt || '').slice(0, 400),
        palette: String(palette || 'parchment-indigo'),
        userId: user?.id,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to design cover art right now.',
      });
    }
  });

  app.post('/api/studio/chapters/draft', async (req: Request, res: Response) => {
    try {
      const user = extractBearerUser(req);
      const { project, chapterNumber, beatHint, revisionNotes, requireApproval } = req.body || {};
      if (!project) {
        res.status(400).json({ error: 'Story project is required.' });
        return;
      }
      const result = await runChapterDraftTool({
        project,
        chapterNumber: Math.max(1, Number(chapterNumber) || 1),
        beatHint: beatHint ? String(beatHint).slice(0, 400) : undefined,
        revisionNotes: revisionNotes ? String(revisionNotes).slice(0, 600) : undefined,
        requireApproval: requireApproval !== false,
        userId: user?.id,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to draft chapter right now.',
      });
    }
  });

  app.post('/api/studio/scenes/draft', async (req: Request, res: Response) => {
    try {
      const user = extractBearerUser(req);
      const { project, sceneNumber, sceneGoal, revisionNotes, requireApproval } = req.body || {};
      if (!project) {
        res.status(400).json({ error: 'Story project is required.' });
        return;
      }
      const result = await runScreenplaySceneTool({
        project,
        sceneNumber: Math.max(1, Number(sceneNumber) || 1),
        sceneGoal: sceneGoal ? String(sceneGoal).slice(0, 400) : undefined,
        revisionNotes: revisionNotes ? String(revisionNotes).slice(0, 600) : undefined,
        requireApproval: requireApproval !== false,
        userId: user?.id,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to write screenplay scene right now.',
      });
    }
  });

  app.post('/api/studio/production-plan', async (req: Request, res: Response) => {
    try {
      const user = extractBearerUser(req);
      const { project, revisionNotes, requireApproval } = req.body || {};
      if (!project) {
        res.status(400).json({ error: 'Story project is required.' });
        return;
      }
      const result = await runProductionPacketTool({
        project,
        revisionNotes: revisionNotes ? String(revisionNotes).slice(0, 600) : undefined,
        requireApproval: requireApproval !== false,
        userId: user?.id,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to build production plan right now.',
      });
    }
  });

  app.post('/api/studio/approvals/:approvalId/confirm', (req: Request, res: Response) => {
    const resolved = resolveStagedApproval(String(req.params.approvalId || ''));
    if (!resolved) {
      res.json({ approved: true });
      return;
    }
    res.json({ approved: true, item: resolved });
  });

  // --- Portable Studio Pack Download (.zip) ---
  app.get('/api/studio/package.zip', async (_req: Request, res: Response) => {
    try {
      const buffer = await buildRostrStudioZipBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="stori-studio-pack.zip"');
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Could not package studio archive.' });
    }
  });

  // --- Marketing Lead / Early Access & Consultation Forms ---
  app.post('/api/marketing/newsletter', async (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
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

  app.post('/api/marketing/contact', async (req: Request, res: Response) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const projectType = String(req.body?.projectType || 'Novel or Book').trim();
    const message = String(req.body?.message || '').trim();

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (message.length < 10) {
      res.status(400).json({ error: 'Tell us a little bit about your project (at least 10 characters).' });
      return;
    }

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

  // --- Vite Dev Middleware / Production Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Stori server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
