import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { buildPortableComposioAdapterCode } from './composio.ts';
import { discoverAllRostrAgents, loadSagAftraRepository } from './registry.ts';

export async function buildRostrStudioZipBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  const agents = discoverAllRostrAgents();
  const sagAftraRepo = loadSagAftraRepository();

  const ledger = {
    generatedAt: new Date().toISOString(),
    platform: 'Stori Creative Studio',
    architecture: 'ROSTR Multi-Agent Framework',
    hostingTargets: ['Vercel Serverless', 'Agent37 Sandbox Gateway', 'Node.js / Express'],
    databaseTarget: 'Supabase PostgreSQL',
    agents: agents.map((a) => ({
      slug: a.manifest.slug,
      name: a.manifest.name,
      version: a.manifest.version,
      validated: a.validation.valid,
      gatedTools: a.manifest.tools.filter((t) => t.requiresApproval).map((t) => t.name),
    })),
  };

  zip.file('data/rostr-manifest-ledger.json', JSON.stringify(ledger, null, 2));
  zip.file('knowledge/sag-aftra/repository.json', JSON.stringify(sagAftraRepo, null, 2));
  zip.file('integrations/composio-mcp-adapter.js', buildPortableComposioAdapterCode());

  const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    zip.file('supabase/schema.sql', fs.readFileSync(schemaPath, 'utf8'));
  }

  const vercelPath = path.resolve(process.cwd(), 'vercel.json');
  if (fs.existsSync(vercelPath)) {
    zip.file('vercel.json', fs.readFileSync(vercelPath, 'utf8'));
  }

  for (const agent of agents) {
    const base = `agents/${agent.manifest.slug}`;
    zip.file(`${base}/manifest.json`, JSON.stringify(agent.manifest, null, 2));
    zip.file(`${base}/instructions.md`, agent.instructions);
    for (const skill of agent.skillsContent) {
      zip.file(`${base}/${skill.file}`, skill.content);
    }
  }

  zip.file(
    'README.md',
    `# Stori Portable Studio Pack\n\nThis archive contains your complete Stori creative team workflow, SAG-AFTRA production reference library, Supabase PostgreSQL schema, Vercel hosting config, and Composio integration adapter.\n\n## Included\n- 4 validated creative specialists (Story Architect, Character Director, Manuscript Writer, SAG-AFTRA Producer)\n- SAG-AFTRA Low Budget, New Media & AI Digital Replica compliance reference repository\n- Supabase schema with Row Level Security policies\n- Vercel deployment configuration & optional Composio adapter\n`
  );

  zip.file(
    'LICENSE.txt',
    `Stori Studio Portable Pack\nCopyright (c) ${new Date().getFullYear()} Stori.\nAll generated story manuscripts, screenplays, and character profiles remain 100% owned by the creator.\n`
  );

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
