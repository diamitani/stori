/**
 * Tools the Showrunner agent can call. Each tool is a small, typed, auditable function.
 *
 * Safety model (human-in-the-loop):
 *   - Read tools (search, read, classify, analyze) run freely.
 *   - Tools that would change the writer's project never write directly. They return a
 *     PROPOSAL (outline, cast, bible) or a staged APPROVAL (chapter, scene, production plan)
 *     that the writer accepts in the UI.
 *   - "generative" tools cost one AI action each and are capped per run.
 */
import crypto from 'crypto';
import type {
  AgentDocument,
  AgentProposal,
  ProductionPlan,
  ResourceKind,
  StagedDraftApproval,
  StoryProject,
} from '../../src/types/stori.ts';
import { generateStructuredJson } from '../ai/llm.ts';
import { getResource, searchResources } from '../resources/library.ts';
import { getSkill } from '../skills/registry.ts';
import {
  classifySagAftraTier,
  runChapterDraftTool,
  runCharacterEnsembleTool,
  runProductionPacketTool,
  runScreenplaySceneTool,
  runSeriesBibleTool,
  runStoryArchitectureTool,
} from '../rostr/runtime.ts';
import { analyzeProjectInSandbox } from '../sandbox/agent37.ts';
import { evaluateWorkflow } from '../../src/lib/workflow.ts';
import { listAssets, readAssetText } from '../workspace/store.ts';

export interface ToolContext {
  project: StoryProject;
  userId: string | null;
  citations: Map<string, { slug: string; title: string; kind: ResourceKind }>;
  proposals: AgentProposal[];
  documents: AgentDocument[];
  approvals: StagedDraftApproval[];
}

export interface ToolResult {
  ok: boolean;
  summary: string; // one line shown in the UI step list
  observation: string; // what the model sees next
}

export interface AgentTool {
  name: string;
  label: string;
  description: string;
  input: string; // JSON shape shown to the model
  generative: boolean;
  run: (input: Record<string, unknown>, ctx: ToolContext) => Promise<ToolResult>;
}

const str = (v: unknown, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : undefined);

function cite(ctx: ToolContext, slug: string) {
  const doc = getResource(slug);
  if (doc) ctx.citations.set(slug, { slug, title: doc.title, kind: doc.kind });
}

export const AGENT_TOOLS: AgentTool[] = [
  {
    name: 'search_resources',
    label: 'Searched the Stori library',
    description:
      'Keyword search over Stori articles, templates and docs (story craft, query letters, copyright, SAG-AFTRA, budgeting, AI consent). Use before giving factual or industry guidance.',
    input: '{"query": string, "kind"?: "article"|"template"|"doc"}',
    generative: false,
    async run(input, ctx) {
      const query = str(input.query, 200);
      const kind = ['article', 'template', 'doc'].includes(String(input.kind)) ? (input.kind as ResourceKind) : undefined;
      const hits = searchResources(query, 5, kind);
      if (!hits.length) return { ok: true, summary: `No library matches for "${query}"`, observation: 'No matching resources.' };
      for (const h of hits.slice(0, 3)) cite(ctx, h.slug);
      return {
        ok: true,
        summary: `${hits.length} matches for "${query}"`,
        observation: hits
          .map((h) => `[${h.slug}] ${h.title} › ${h.heading} (${h.kind})\n${h.excerpt}`)
          .join('\n\n---\n\n'),
      };
    },
  },
  {
    name: 'read_resource',
    label: 'Read a library resource',
    description: 'Read the full text of one resource by slug (from search results). Cite it in your answer.',
    input: '{"slug": string}',
    generative: false,
    async run(input, ctx) {
      const doc = getResource(str(input.slug, 100));
      if (!doc) return { ok: false, summary: 'Resource not found', observation: 'No resource with that slug. Search first.' };
      cite(ctx, doc.slug);
      return { ok: true, summary: `Read “${doc.title}”`, observation: doc.body.slice(0, 7000) };
    },
  },
  {
    name: 'read_project',
    label: 'Read the project',
    description:
      'Read part of the current project. section: "chapters" (optionally number), "scenes" (optionally number), "characters", "outline", "bible", "production".',
    input: '{"section": string, "number"?: number}',
    generative: false,
    async run(input, ctx) {
      const p = ctx.project;
      const section = str(input.section, 30);
      const n = num(input.number);
      let out: unknown;
      if (section === 'chapters') {
        out = n
          ? p.chapters.find((c) => c.number === n) || 'No such chapter.'
          : p.chapters.map((c) => ({ number: c.number, title: c.title, summary: c.summary, words: c.content.split(/\s+/).length }));
      } else if (section === 'scenes') {
        out = n
          ? p.scenes.find((s) => s.sceneNumber === n) || 'No such scene.'
          : p.scenes.map((s) => ({ number: s.sceneNumber, heading: s.heading, summary: s.summary }));
      } else if (section === 'characters') out = p.characters;
      else if (section === 'outline') out = p.outline;
      else if (section === 'bible') out = p.seriesBible;
      else if (section === 'production') {
        const { aiConsentChecklist: _a, signatorySteps: _s, ...rest } = p.productionPlan;
        out = rest;
      } else return { ok: false, summary: 'Unknown section', observation: 'Unknown section name.' };
      return { ok: true, summary: `Read project ${section}${n ? ` #${n}` : ''}`, observation: JSON.stringify(out).slice(0, 7000) };
    },
  },
  {
    name: 'get_workflow',
    label: 'Checked the guided workflow',
    description:
      'The project\'s step-by-step workflow (develop → write → revise → protect & pitch, or the production equivalent): every step with its status, what "done" means and the guide to follow. Use when the writer asks what to do next, how far along they are, or seems stuck.',
    input: '{}',
    generative: false,
    async run(_input, ctx) {
      const wf = evaluateWorkflow(ctx.project);
      const lines = wf.stages.map(
        (s) =>
          `${s.title} (${s.done}/${s.total}):\n` +
          s.tasks
            .map((t) => `  - [${t.status}] ${t.title} (key ${t.key}). Done when: ${t.doneWhen}. Guides: ${t.guides.join(', ') || 'none'}`)
            .join('\n')
      );
      for (const slug of wf.next?.guides || []) cite(ctx, slug);
      return {
        ok: true,
        summary: `Workflow ${wf.percent}% complete · next: ${wf.next?.title || 'all done'}`,
        observation: `Format: ${wf.format}. ${wf.done}/${wf.total} done. Current stage: ${wf.currentStage}.\n${lines.join('\n')}`,
      };
    },
  },
  {
    name: 'list_files',
    label: 'Listed project files',
    description: 'List files the writer uploaded to this project (manuscripts, scripts, research, contracts). Signed-in writers only.',
    input: '{}',
    generative: false,
    async run(_input, ctx) {
      if (!ctx.userId) return { ok: false, summary: 'Sign in to use files', observation: 'The writer is a guest, so there are no stored files.' };
      const files = await listAssets(ctx.userId, ctx.project.id);
      if (!files.length) return { ok: true, summary: 'No files uploaded', observation: 'No files uploaded to this project yet.' };
      return {
        ok: true,
        summary: `${files.length} file${files.length === 1 ? '' : 's'} in the workspace`,
        observation: files
          .map((f) => `- ${f.fileName} (${f.kind}, ${Math.ceil(f.sizeBytes / 1024)} KB, id ${f.id})${f.notes ? ` notes: ${f.notes}` : ''}`)
          .join('\n'),
      };
    },
  },
  {
    name: 'read_file',
    label: 'Read an uploaded file',
    description:
      'Read the text of an uploaded file by file name (or id). Works for .md, .txt, .fountain, .fdx, .csv and .json. Use it to review a manuscript or script the writer uploaded.',
    input: '{"file": string}',
    generative: false,
    async run(input, ctx) {
      if (!ctx.userId) return { ok: false, summary: 'Sign in to use files', observation: 'The writer is a guest, so there are no stored files.' };
      const ref = str(input.file, 200);
      if (!ref) return { ok: false, summary: 'No file named', observation: 'Pass {"file": "<file name or id>"}.' };
      const { asset, text, truncated } = await readAssetText(ctx.userId, ctx.project.id, ref, 30000);
      return {
        ok: true,
        summary: `Read ${asset.fileName}${truncated ? ' (first part)' : ''}`,
        observation: `FILE ${asset.fileName}${truncated ? ' (truncated to the first 30,000 characters)' : ''}:\n${text}`,
      };
    },
  },
  {
    name: 'classify_sag_aftra',
    label: 'Matched a SAG-AFTRA agreement',
    description:
      'Deterministic calculator: matches budget/runtime/distribution to a SAG-AFTRA low-budget agreement tier and estimates principal scale + pension & health. ALWAYS use this instead of quoting rates from memory.',
    input:
      '{"totalBudget": number, "distributionType": "theatrical"|"new-media", "estimatedRuntimeMinutes"?: number, "shootDays"?: number, "principalCastCount"?: number}',
    generative: false,
    async run(input, ctx) {
      const plan = ctx.project.productionPlan;
      const r = classifySagAftraTier({
        totalBudget: num(input.totalBudget) ?? plan.totalBudget,
        distributionType: input.distributionType === 'new-media' ? 'new-media' : input.distributionType === 'theatrical' ? 'theatrical' : plan.distributionType,
        estimatedRuntimeMinutes: num(input.estimatedRuntimeMinutes) ?? plan.estimatedRuntimeMinutes,
        shootDays: num(input.shootDays) ?? plan.shootDays,
        principalCastCount: num(input.principalCastCount) ?? plan.principalCastCount,
      });
      cite(ctx, 'sag-aftra-low-budget-agreements-explained');
      return {
        ok: true,
        summary: `${r.agreement.name}`,
        observation: JSON.stringify({
          agreement: r.agreement.name,
          code: r.agreement.code,
          payTerms: r.agreement.payTerms,
          keyRequirements: r.agreement.keyRequirements,
          estimatedPrincipalScale: r.estimatedCastScaleTotal,
          estimatedPensionHealth: r.estimatedPensionHealth,
          disclaimer: 'Planning estimate from Stori reference data. Confirm current rates with SAG-AFTRA before hiring.',
        }),
      };
    },
  },
  {
    name: 'analyze_manuscript',
    label: 'Ran manuscript analytics in the sandbox',
    description:
      'Runs deterministic analytics on drafted chapters and scenes in the writer’s isolated Agent37 sandbox: word counts, readability, dialogue share, adverb density, repeated words, screenplay page count, lines per character.',
    input: '{}',
    generative: false,
    async run(_input, ctx) {
      const r = await analyzeProjectInSandbox(ctx.project, ctx.userId);
      return {
        ok: true,
        summary: `Analytics computed (${r.ranIn === 'agent37' ? 'Agent37 sandbox' : 'local runner'})`,
        observation: JSON.stringify({ ranIn: r.ranIn, workspacePath: r.workspacePath, ...r.analytics }).slice(0, 6000),
      };
    },
  },
  {
    name: 'critique_logline',
    label: 'Scored the logline',
    description: 'Scores a logline against Stori’s 5-part rubric and returns specific fixes plus two rewrites.',
    input: '{"logline"?: string}',
    generative: true,
    async run(input, ctx) {
      const logline = str(input.logline, 600) || ctx.project.logline;
      if (!logline) return { ok: false, summary: 'No logline to critique', observation: 'The project has no logline yet.' };
      const guide = getResource('how-to-write-a-logline');
      if (guide) cite(ctx, guide.slug);
      const r = await generateStructuredJson<{
        score: number;
        checks: { element: string; present: boolean; note: string }[];
        rewrites: string[];
      }>({
        systemInstruction: `You are a development executive scoring loglines. Use this house guide:\n${guide?.body.slice(0, 4000) || ''}`,
        prompt: `Genre: ${ctx.project.genre}\nLogline: ${logline}\n\nScore 0-10. Check: protagonist (specific + flawed), inciting incident, goal, antagonistic force, stakes, irony/hook. Give 2 rewrites under 35 words.`,
        schema: {
          type: 'object',
          properties: {
            score: { type: 'number' },
            checks: {
              type: 'array',
              items: {
                type: 'object',
                properties: { element: { type: 'string' }, present: { type: 'boolean' }, note: { type: 'string' } },
                required: ['element', 'present', 'note'],
              },
            },
            rewrites: { type: 'array', items: { type: 'string' } },
          },
          required: ['score', 'checks', 'rewrites'],
        },
      });
      if (r.rewrites?.[0]) {
        ctx.proposals.push({
          id: `prp_${crypto.randomUUID().slice(0, 8)}`,
          label: 'Use rewritten logline',
          description: r.rewrites[0],
          patch: { logline: r.rewrites[0] },
        });
      }
      return { ok: true, summary: `Logline scored ${r.score}/10`, observation: JSON.stringify(r) };
    },
  },
  {
    name: 'generate_outline',
    label: 'Built title, logline & 3-act outline',
    description: 'Story Architect specialist: builds title, logline, synopsis, themes and a 6-beat outline. Result is proposed to the writer, not applied.',
    input: '{"premise"?: string, "genre"?: string, "tone"?: string}',
    generative: true,
    async run(input, ctx) {
      const p = ctx.project;
      const premise = str(input.premise, 2000) || p.premise;
      if (!premise || premise.length < 5) return { ok: false, summary: 'Needs a premise', observation: 'Ask the writer for a premise first.' };
      const r = await runStoryArchitectureTool({
        premise,
        genre: str(input.genre, 80) || p.genre,
        tone: str(input.tone, 80) || p.tone,
        primaryFormat: p.primaryFormat,
        userId: ctx.userId,
      });
      ctx.proposals.push({
        id: `prp_${crypto.randomUUID().slice(0, 8)}`,
        label: `Apply outline: “${r.title}”`,
        description: r.logline,
        patch: { title: r.title, logline: r.logline, synopsis: r.synopsis, themes: r.themes, outline: r.outline },
      });
      return { ok: true, summary: `Outline proposed: “${r.title}”`, observation: JSON.stringify({ ...r, outline: r.outline.map((b) => `${b.act}: ${b.title}`) }) };
    },
  },
  {
    name: 'generate_cast',
    label: 'Built a 4-character ensemble',
    description: 'Character Director specialist: creates a principal ensemble (goals, flaws, arcs, voice). Proposed, not applied.',
    input: '{}',
    generative: true,
    async run(_input, ctx) {
      const characters = await runCharacterEnsembleTool({ project: ctx.project, userId: ctx.userId });
      ctx.proposals.push({
        id: `prp_${crypto.randomUUID().slice(0, 8)}`,
        label: `Replace cast with ${characters.length} new characters`,
        description: characters.map((c) => `${c.name} — ${c.role}`).join('; '),
        patch: { characters },
      });
      return { ok: true, summary: `Cast proposed: ${characters.map((c) => c.name).join(', ')}`, observation: JSON.stringify(characters.map((c) => ({ name: c.name, role: c.role, goal: c.goal, flaw: c.flaw }))) };
    },
  },
  {
    name: 'generate_series_bible',
    label: 'Compiled the series bible',
    description: 'Story Architect specialist: world premise, rules, locations, comparables, season arc. Proposed, not applied.',
    input: '{}',
    generative: true,
    async run(_input, ctx) {
      const seriesBible = await runSeriesBibleTool({ project: ctx.project, userId: ctx.userId });
      ctx.proposals.push({
        id: `prp_${crypto.randomUUID().slice(0, 8)}`,
        label: 'Apply new series bible',
        description: seriesBible.worldPremise.slice(0, 220),
        patch: { seriesBible },
      });
      return { ok: true, summary: 'Series bible proposed', observation: JSON.stringify(seriesBible).slice(0, 4000) };
    },
  },
  {
    name: 'draft_chapter',
    label: 'Drafted a chapter for review',
    description: 'Manuscript Writer specialist: drafts a 650–950 word chapter. Goes to the writer’s review gate.',
    input: '{"chapterNumber"?: number, "beatHint"?: string, "revisionNotes"?: string}',
    generative: true,
    async run(input, ctx) {
      const r = await runChapterDraftTool({
        project: ctx.project,
        chapterNumber: num(input.chapterNumber) ?? ctx.project.chapters.length + 1,
        beatHint: str(input.beatHint) || undefined,
        revisionNotes: str(input.revisionNotes, 600) || undefined,
        requireApproval: true,
        userId: ctx.userId,
      });
      if (r.approval) ctx.approvals.push(r.approval);
      return { ok: true, summary: `Chapter ${r.chapter.number} “${r.chapter.title}” awaiting review`, observation: `Drafted. Summary: ${r.chapter.summary}` };
    },
  },
  {
    name: 'draft_scene',
    label: 'Wrote a screenplay scene for review',
    description: 'Manuscript Writer specialist: writes an industry-formatted screenplay scene. Goes to the review gate.',
    input: '{"sceneNumber"?: number, "sceneGoal"?: string, "revisionNotes"?: string}',
    generative: true,
    async run(input, ctx) {
      const r = await runScreenplaySceneTool({
        project: ctx.project,
        sceneNumber: num(input.sceneNumber) ?? ctx.project.scenes.length + 1,
        sceneGoal: str(input.sceneGoal) || undefined,
        revisionNotes: str(input.revisionNotes, 600) || undefined,
        requireApproval: true,
        userId: ctx.userId,
      });
      if (r.approval) ctx.approvals.push(r.approval);
      return { ok: true, summary: `Scene ${r.scene.sceneNumber} awaiting review`, observation: `Wrote ${r.scene.heading}. ${r.scene.summary}` };
    },
  },
  {
    name: 'build_production_plan',
    label: 'Built the production plan for review',
    description: 'SAG-AFTRA Producer specialist: agreement match, cast scale + P&H, phased schedule, AI-consent checklist. Goes to the review gate.',
    input: '{"totalBudget"?: number, "shootDays"?: number, "principalCastCount"?: number, "distributionType"?: "theatrical"|"new-media", "estimatedRuntimeMinutes"?: number}',
    generative: true,
    async run(input, ctx) {
      const cur = ctx.project.productionPlan;
      const plan: ProductionPlan = {
        ...cur,
        totalBudget: num(input.totalBudget) ?? cur.totalBudget,
        shootDays: num(input.shootDays) ?? cur.shootDays,
        principalCastCount: num(input.principalCastCount) ?? cur.principalCastCount,
        estimatedRuntimeMinutes: num(input.estimatedRuntimeMinutes) ?? cur.estimatedRuntimeMinutes,
        distributionType: input.distributionType === 'new-media' ? 'new-media' : input.distributionType === 'theatrical' ? 'theatrical' : cur.distributionType,
      };
      const r = await runProductionPacketTool({ project: { ...ctx.project, productionPlan: plan }, requireApproval: true, userId: ctx.userId });
      if (r.approval) ctx.approvals.push(r.approval);
      cite(ctx, 'sag-aftra-low-budget-agreements-explained');
      return { ok: true, summary: `Production plan (${r.productionPlan.recommendedAgreementName}) awaiting review`, observation: r.productionPlan.executiveSummary.slice(0, 1500) };
    },
  },
  {
    name: 'fill_template',
    label: 'Filled a template',
    description: 'Fills one of the library templates (by slug) with this project’s details and returns a ready-to-edit document. Use search_resources with kind "template" to find slugs.',
    input: '{"slug": string, "notes"?: string}',
    generative: true,
    async run(input, ctx) {
      const tpl = getResource(str(input.slug, 100));
      if (!tpl || tpl.kind !== 'template') return { ok: false, summary: 'Template not found', observation: 'Unknown template slug. Search templates first.' };
      cite(ctx, tpl.slug);
      const p = ctx.project;
      const r = await generateStructuredJson<{ markdown: string; missing: string[] }>({
        systemInstruction:
          'You fill professional templates for writers and producers. Keep the template structure and headings. Use ONLY facts from the project data; where something is unknown, leave a clear [BRACKETED PLACEHOLDER] and list it under missing. Never invent credits, awards, sales figures, agents or contacts.',
        prompt: `TEMPLATE (${tpl.title}):\n${tpl.body.slice(0, 7000)}\n\nPROJECT DATA:\n${JSON.stringify({
          title: p.title,
          genre: p.genre,
          tone: p.tone,
          format: p.primaryFormat,
          logline: p.logline,
          synopsis: p.synopsis,
          themes: p.themes,
          outline: p.outline.map((b) => `${b.act} — ${b.title}: ${b.summary}`),
          characters: p.characters.map((c) => ({ name: c.name, role: c.role, goal: c.goal, flaw: c.flaw, arc: c.arc })),
          bible: p.seriesBible,
          production: { budget: p.productionPlan.totalBudget, shootDays: p.productionPlan.shootDays, distribution: p.productionPlan.distributionType },
          author: p.coverArt?.authorName,
          wordCount: p.chapters.reduce((n, c) => n + c.content.split(/\s+/).length, 0),
        }).slice(0, 9000)}\n\nWRITER NOTES: ${str(input.notes, 800) || 'none'}`,
        schema: {
          type: 'object',
          properties: { markdown: { type: 'string' }, missing: { type: 'array', items: { type: 'string' } } },
          required: ['markdown', 'missing'],
        },
        maxTokens: 6000,
      });
      ctx.documents.push({ id: `doc_${crypto.randomUUID().slice(0, 8)}`, title: `${tpl.title} — ${p.title}`, markdown: r.markdown, templateSlug: tpl.slug });
      return {
        ok: true,
        summary: `Filled “${tpl.title}”`,
        observation: `Document created. Placeholders the writer must complete: ${r.missing.join('; ') || 'none'}`,
      };
    },
  },
];

AGENT_TOOLS.push({
  name: 'use_skill',
  label: 'Loaded a skill',
  description: 'Load the playbook for one of the SKILLS listed above, then follow it.',
  input: '{"skill_id": "logline-doctor"}',
  generative: false,
  run: async (input) => {
    const skill = getSkill(str(input.skill_id, 60));
    if (!skill) return { ok: false, summary: 'Unknown skill', observation: 'No skill with that id.' };
    return { ok: true, summary: `Using “${skill.name}”`, observation: `Follow this playbook:\n${skill.instructions}` };
  },
});

export const TOOL_BY_NAME = new Map(AGENT_TOOLS.map((t) => [t.name, t]));
