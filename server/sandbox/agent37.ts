/**
 * Agent37 sandbox integration (https://www.agent37.com/docs).
 *
 * Each signed-in writer gets one persistent, isolated Linux sandbox ("instance") that the
 * Showrunner agent uses as its workspace:
 *   - the project's manuscript, screenplay and bible are written to ~/stori/<projectId>/
 *   - analytics code runs there (never on our web server, never in another user's box)
 *   - the instance auto-sleeps when idle, so it costs disk-only rates between sessions
 *
 * Without AGENT37_API_KEY the same jobs run in-process, so local dev needs no account.
 *
 * API planes (per Agent37 docs):
 *   control  https://api.agent37.com/v1/instances        Authorization: Bearer <key>
 *   exec     https://sandbox.agent37.app/v1/instances/{id}/exec   X-Agent37-Key: <key>
 */
import crypto from 'crypto';
import type { StoryProject } from '../../src/types/stori.ts';
import { getSupabaseAdmin } from '../supabase/client.ts';
import { analyzeStoryWorkspace, type StoryAnalytics } from './analysis.ts';

const CONTROL_BASE = 'https://api.agent37.com/v1';
const EXEC_BASE = process.env.AGENT37_SANDBOX_BASE?.trim() || 'https://sandbox.agent37.app/v1';

const instanceByOwner = new Map<string, string>();

function apiKey(): string | null {
  const k = process.env.AGENT37_API_KEY?.trim();
  return k && k.length > 10 ? k : null;
}

export function getSandboxStatus() {
  return {
    provider: apiKey() ? 'agent37' : 'local',
    configured: Boolean(apiKey()),
    template: process.env.AGENT37_TEMPLATE?.trim() || 'agent37-base',
  };
}

async function control<T>(method: string, pathname: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(`${CONTROL_BASE}${pathname}`, {
    method,
    headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Agent37 ${method} ${pathname} failed (${res.status}): ${JSON.stringify(data).slice(0, 200)}`);
  return data as T;
}

export async function execInSandbox(
  instanceId: string,
  command: string,
  opts: { name?: string } = {}
): Promise<{ exit_code: number; stdout: string; stderr: string; truncated: boolean }> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(`${EXEC_BASE}/instances/${encodeURIComponent(instanceId)}/exec`, {
      method: 'POST',
      headers: { 'X-Agent37-Key': apiKey() || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ command, ...(opts.name ? { name: opts.name } : {}) }),
      signal: AbortSignal.timeout(90_000),
    });
    // 409/503 try_again and wake errors are documented as safe to retry.
    if ((res.status === 409 || res.status === 503) && attempt < 2) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Agent37 exec failed (${res.status}): ${JSON.stringify(data).slice(0, 200)}`);
    return data as { exit_code: number; stdout: string; stderr: string; truncated: boolean };
  }
  throw new Error('Agent37 sandbox is busy. Please try again.');
}

async function lookupStoredInstance(ownerId: string): Promise<string | null> {
  const cached = instanceByOwner.get(ownerId);
  if (cached) return cached;
  const admin = getSupabaseAdmin();
  if (!admin) return null;
  const { data } = await admin.from('stori_profiles').select('sandbox_instance_id').eq('id', ownerId).maybeSingle();
  const id = (data as { sandbox_instance_id?: string } | null)?.sandbox_instance_id || null;
  if (id) instanceByOwner.set(ownerId, id);
  return id;
}

/** Returns this writer's sandbox, creating it on first use. */
export async function ensureSandbox(ownerId: string): Promise<string> {
  const existing = await lookupStoredInstance(ownerId);
  if (existing) {
    try {
      const inst = await control<{ id: string; status: string }>('GET', `/instances/${existing}`);
      if (inst.status === 'stopped') await control('POST', `/instances/${existing}/start`);
      if (inst.status !== 'failed') return existing;
    } catch {
      // deleted or unreachable — create a fresh one below
    }
  }

  const ownerHash = crypto.createHash('sha256').update(ownerId).digest('hex').slice(0, 24);
  const created = await control<{ id: string }>(
    'POST',
    '/instances',
    {
      template: getSandboxStatus().template,
      name: `stori-${ownerHash.slice(0, 10)}`,
      metadata: { app: 'stori', owner: ownerHash },
      auto_sleep: true,
      idle_timeout_seconds: 600,
    },
    { 'Idempotency-Key': `stori-${ownerHash}` }
  );

  instanceByOwner.set(ownerId, created.id);
  const admin = getSupabaseAdmin();
  if (admin) {
    await admin
      .from('stori_profiles')
      .update({ sandbox_instance_id: created.id })
      .eq('id', ownerId)
      .then(
        () => undefined,
        () => undefined
      );
  }
  return created.id;
}

function safeSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'project';
}

function toMarkdownManuscript(project: StoryProject) {
  return [
    `# ${project.title}`,
    project.logline ? `> ${project.logline}` : '',
    ...project.chapters.map((c) => `\n## Chapter ${c.number}: ${c.title}\n\n${c.content}`),
  ].join('\n');
}

function toFountain(project: StoryProject) {
  const out: string[] = [`Title: ${project.title}`, ''];
  for (const scene of project.scenes) {
    for (const b of scene.blocks) {
      if (b.type === 'slugline') out.push('', b.text.toUpperCase(), '');
      else if (b.type === 'character') out.push('', b.text.toUpperCase());
      else if (b.type === 'parenthetical') out.push(b.text.startsWith('(') ? b.text : `(${b.text})`);
      else if (b.type === 'transition') out.push('', `> ${b.text.toUpperCase()}`, '');
      else out.push(b.text, b.type === 'action' ? '' : '');
    }
  }
  return out.join('\n');
}

export interface SandboxJobResult {
  ranIn: 'agent37' | 'local';
  instanceId?: string;
  workspacePath?: string;
  analytics: StoryAnalytics;
}

/**
 * Syncs the project into the writer's sandbox and runs analytics there.
 * Guests and local dev run the identical analysis in-process.
 */
export async function analyzeProjectInSandbox(project: StoryProject, ownerId: string | null): Promise<SandboxJobResult> {
  const input = {
    chapters: project.chapters.map((c) => ({ number: c.number, title: c.title, content: c.content })),
    scenes: project.scenes.map((s) => ({ blocks: s.blocks.map((b) => ({ type: b.type, text: b.text })), estimatedPages: s.estimatedPages })),
  };

  if (!apiKey() || !ownerId) {
    return { ranIn: 'local', analytics: analyzeStoryWorkspace(input) };
  }

  const instanceId = await ensureSandbox(ownerId);
  const dir = `$HOME/stori/${safeSegment(project.id)}`;
  const files: Record<string, string> = {
    'input.json': JSON.stringify(input),
    'manuscript.md': toMarkdownManuscript(project),
    'screenplay.fountain': toFountain(project),
    'bible.json': JSON.stringify({ characters: project.characters, seriesBible: project.seriesBible, outline: project.outline }, null, 2),
    'analyze.cjs': `const fs=require('fs');\nconst __name=(f)=>f;\nconst analyzeStoryWorkspace=${analyzeStoryWorkspace.toString()};\nprocess.stdout.write(JSON.stringify(analyzeStoryWorkspace(JSON.parse(fs.readFileSync(__dirname+'/input.json','utf8')))));\n`,
  };

  // exec bodies are capped at 1 MB; base64 keeps arbitrary manuscript text shell-safe.
  const writes = Object.entries(files)
    .map(([name, content]) => `printf '%s' '${Buffer.from(content).toString('base64')}' | base64 -d > "${dir}/${name}"`)
    .join(' && ');
  const command = `mkdir -p "${dir}" && ${writes} && node "${dir}/analyze.cjs"`;
  if (command.length > 900_000) {
    return { ranIn: 'local', analytics: analyzeStoryWorkspace(input) };
  }

  const result = await execInSandbox(instanceId, command);
  if (result.exit_code !== 0) {
    throw new Error(`Sandbox analysis failed: ${result.stderr.slice(0, 300)}`);
  }
  return {
    ranIn: 'agent37',
    instanceId,
    workspacePath: `~/stori/${safeSegment(project.id)}`,
    analytics: JSON.parse(result.stdout) as StoryAnalytics,
  };
}
