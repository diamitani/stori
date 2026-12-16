import fs from 'fs';
import path from 'path';
import type { SagAftraRepository } from '../../src/types/stori.ts';
import { validateRostrManifest, type RostrManifest } from './validator.ts';

export interface LoadedRostrAgent {
  manifest: RostrManifest;
  instructions: string;
  skillsContent: { file: string; content: string }[];
  validation: { valid: boolean; errors: string[] };
}

const ALLOWED_SLUGS = new Set([
  'story-architect',
  'character-director',
  'manuscript-writer',
  'sag-aftra-producer',
]);

const WORKSPACE_ROOT = process.cwd();
const AGENTS_DIR = path.resolve(WORKSPACE_ROOT, 'agents');
const SAG_AFTRA_REPO_PATH = path.resolve(WORKSPACE_ROOT, 'knowledge', 'sag-aftra', 'repository.json');

function assertConfinedPath(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error('Access denied: path outside allowed directory.');
  }
  return resolvedTarget;
}

export function loadSagAftraRepository(): SagAftraRepository {
  const safePath = assertConfinedPath(path.resolve(WORKSPACE_ROOT, 'knowledge'), SAG_AFTRA_REPO_PATH);
  const raw = fs.readFileSync(safePath, 'utf8');
  return JSON.parse(raw) as SagAftraRepository;
}

export function loadRostrAgent(slug: string): LoadedRostrAgent {
  if (!ALLOWED_SLUGS.has(slug)) {
    throw new Error(`Unknown ROSTR agent: ${slug}`);
  }
  const agentDir = assertConfinedPath(AGENTS_DIR, path.join(AGENTS_DIR, slug));
  const manifestPath = assertConfinedPath(agentDir, path.join(agentDir, 'manifest.json'));
  const manifestRaw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as RostrManifest;
  const validation = validateRostrManifest(manifestRaw, slug);

  const instructionsPath = assertConfinedPath(
    agentDir,
    path.join(agentDir, manifestRaw.instructionsFile || 'instructions.md')
  );
  const instructions = fs.readFileSync(instructionsPath, 'utf8');

  const skillsContent: { file: string; content: string }[] = [];
  for (const relSkill of manifestRaw.skills || []) {
    const skillPath = assertConfinedPath(agentDir, path.join(agentDir, relSkill));
    skillsContent.push({
      file: relSkill,
      content: fs.readFileSync(skillPath, 'utf8'),
    });
  }

  return {
    manifest: manifestRaw,
    instructions,
    skillsContent,
    validation,
  };
}

export function discoverAllRostrAgents(): LoadedRostrAgent[] {
  const slugs = Array.from(ALLOWED_SLUGS);
  return slugs.map((slug) => loadRostrAgent(slug));
}
