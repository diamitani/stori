import crypto from 'crypto';
import type {
  Chapter,
  CharacterProfile,
  OutlineBeat,
  ProductionPlan,
  SagAftraAgreement,
  ScreenplayScene,
  SeriesBible,
  StagedDraftApproval,
  StoryProject,
} from '../../src/types/stori.ts';
import { generateStructuredJson } from '../gemini.ts';
import { checkAgentEntitlement } from './entitlements.ts';
import {
  loadRostrAgent,
  loadSagAftraRepository,
  type LoadedRostrAgent,
} from './registry.ts';

const stagedApprovals = new Map<string, StagedDraftApproval>();

function compileAgentPrompt(agent: LoadedRostrAgent, extraContext?: string): string {
  const skillText = agent.skillsContent
    .map((s) => `--- Skill: ${s.file} ---\n${s.content}`)
    .join('\n\n');
  return [
    agent.instructions,
    skillText,
    extraContext ? `--- Grounded Reference Context ---\n${extraContext}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function classifySagAftraTier(params: {
  totalBudget: number;
  estimatedRuntimeMinutes: number;
  distributionType: 'theatrical' | 'new-media';
  shootDays: number;
  principalCastCount: number;
}): {
  agreement: SagAftraAgreement;
  estimatedCastScaleTotal: number;
  estimatedPensionHealth: number;
  pensionHealthRate: number;
} {
  const repo = loadSagAftraRepository();
  const budget = Math.max(0, Number(params.totalBudget) || 0);
  const runtime = Math.max(1, Number(params.estimatedRuntimeMinutes) || 90);
  const shootDays = Math.max(1, Number(params.shootDays) || 12);
  const castCount = Math.max(1, Number(params.principalCastCount) || 4);

  let selected = repo.agreements[0];

  if (budget <= 20000) {
    selected = repo.agreements.find((a) => a.id === 'micro-budget') || selected;
  } else if (budget <= 50000 && runtime <= 40) {
    selected = repo.agreements.find((a) => a.id === 'short-project') || selected;
  } else if (params.distributionType === 'new-media') {
    if (budget <= 300000) {
      selected = repo.agreements.find((a) => a.id === 'new-media-cat-a') || selected;
    } else {
      selected = repo.agreements.find((a) => a.id === 'new-media-cat-b') || selected;
    }
  } else {
    if (budget < 300000) {
      selected = repo.agreements.find((a) => a.id === 'ultra-low-budget') || selected;
    } else if (budget <= 700000) {
      selected = repo.agreements.find((a) => a.id === 'moderate-low-budget') || selected;
    } else {
      selected = repo.agreements.find((a) => a.id === 'low-budget-theatrical') || selected;
    }
  }

  const avgDaysPerActor = Math.max(1, Math.round(shootDays * 0.65));
  const dailyRate = selected.dayRate || 0;
  const estimatedCastScaleTotal = Math.round(dailyRate * avgDaysPerActor * castCount);
  const estimatedPensionHealth = Math.round(
    estimatedCastScaleTotal * repo.pensionAndHealthRate
  );

  return {
    agreement: selected,
    estimatedCastScaleTotal,
    estimatedPensionHealth,
    pensionHealthRate: repo.pensionAndHealthRate,
  };
}

export function getStagedApproval(approvalId: string): StagedDraftApproval | null {
  return stagedApprovals.get(approvalId) || null;
}

export function resolveStagedApproval(approvalId: string): StagedDraftApproval | null {
  const item = stagedApprovals.get(approvalId) || null;
  if (item) {
    stagedApprovals.delete(approvalId);
  }
  return item;
}

export async function runStoryArchitectureTool(params: {
  premise: string;
  genre: string;
  tone: string;
  primaryFormat: string;
  userId?: string | null;
}): Promise<{
  title: string;
  logline: string;
  synopsis: string;
  themes: string[];
  outline: OutlineBeat[];
}> {
  const entitlement = checkAgentEntitlement({
    agentSlug: 'story-architect',
    toolName: 'build_story_outline',
    userId: params.userId,
  });
  if (!entitlement.allowed) {
    throw new Error(entitlement.reason || 'Action not permitted.');
  }

  const agent = loadRostrAgent('story-architect');
  const systemInstruction = compileAgentPrompt(agent);

  const result = await generateStructuredJson<{
    title: string;
    logline: string;
    synopsis: string;
    themes: string[];
    outline: { act: 'Act I' | 'Act II' | 'Act III'; title: string; summary: string; stakes: string }[];
  }>({
    systemInstruction,
    thinkingLevel: 'low',
    prompt: `Develop a complete, original narrative blueprint from this creative idea:
Premise: ${params.premise}
Genre: ${params.genre}
Tone: ${params.tone}
Primary Format: ${params.primaryFormat}

Return a memorable title, a studio-grade logline (1–2 sentences), a vivid 2-paragraph synopsis, 3 core themes, and a 6-beat three-act outline (2 beats in Act I, 2 beats in Act II, 2 beats in Act III).`,
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        logline: { type: 'string' },
        synopsis: { type: 'string' },
        themes: { type: 'array', items: { type: 'string' } },
        outline: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              act: { type: 'string', enum: ['Act I', 'Act II', 'Act III'] },
              title: { type: 'string' },
              summary: { type: 'string' },
              stakes: { type: 'string' },
            },
            required: ['act', 'title', 'summary', 'stakes'],
          },
        },
      },
      required: ['title', 'logline', 'synopsis', 'themes', 'outline'],
    },
  });

  return {
    ...result,
    outline: (result.outline || []).map((b, idx) => ({
      ...b,
      id: `beat_${idx + 1}_${crypto.randomUUID().slice(0, 6)}`,
    })),
  };
}

export async function runCharacterEnsembleTool(params: {
  project: Pick<StoryProject, 'title' | 'premise' | 'logline' | 'genre' | 'tone'>;
  userId?: string | null;
}): Promise<CharacterProfile[]> {
  const entitlement = checkAgentEntitlement({
    agentSlug: 'character-director',
    toolName: 'forge_character_profiles',
    userId: params.userId,
  });
  if (!entitlement.allowed) throw new Error(entitlement.reason || 'Action not permitted.');

  const agent = loadRostrAgent('character-director');
  const systemInstruction = compileAgentPrompt(agent);

  const result = await generateStructuredJson<{
    characters: Omit<CharacterProfile, 'id'>[];
  }>({
    systemInstruction,
    thinkingLevel: 'low',
    prompt: `Create a memorable 4-character principal ensemble for this story:
Title: ${params.project.title}
Logline: ${params.project.logline}
Premise: ${params.project.premise}
Genre & Tone: ${params.project.genre} / ${params.project.tone}

Ensure strong contrast in goals, flaws, dialogue voice, and clear casting tiers.`,
    schema: {
      type: 'object',
      properties: {
        characters: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              role: { type: 'string' },
              castingTier: {
                type: 'string',
                enum: ['Principal Lead', 'Supporting Principal', 'Day Player', 'Recurring Guest'],
              },
              ageRange: { type: 'string' },
              goal: { type: 'string' },
              flaw: { type: 'string' },
              arc: { type: 'string' },
              voiceNotes: { type: 'string' },
              relationships: { type: 'string' },
            },
            required: [
              'name',
              'role',
              'castingTier',
              'ageRange',
              'goal',
              'flaw',
              'arc',
              'voiceNotes',
              'relationships',
            ],
          },
        },
      },
      required: ['characters'],
    },
  });

  return (result.characters || []).map((c, idx) => ({
    ...c,
    id: `char_${idx + 1}_${crypto.randomUUID().slice(0, 6)}`,
  }));
}

export async function runSeriesBibleTool(params: {
  project: Pick<StoryProject, 'title' | 'premise' | 'logline' | 'genre' | 'tone' | 'characters'>;
  userId?: string | null;
}): Promise<SeriesBible> {
  const agent = loadRostrAgent('story-architect');
  const systemInstruction = compileAgentPrompt(agent);

  const charSummary = params.project.characters
    .map((c) => `${c.name} (${c.role}): wants ${c.goal}`)
    .join('; ');

  return generateStructuredJson<SeriesBible>({
    systemInstruction,
    thinkingLevel: 'low',
    prompt: `Compile a cohesive Series Bible & Worldbuilding Dossier for:
Title: ${params.project.title}
Logline: ${params.project.logline}
Genre/Tone: ${params.project.genre} / ${params.project.tone}
Characters: ${charSummary || 'To be cast'}

Provide a rich world premise, 4 concrete world rules, 3 iconic recurring locations, 3 tonal comparable titles, and a compelling Season 1 / Book Series arc.`,
    schema: {
      type: 'object',
      properties: {
        worldPremise: { type: 'string' },
        worldRules: { type: 'array', items: { type: 'string' } },
        keyLocations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              atmosphere: { type: 'string' },
              dramaticPurpose: { type: 'string' },
            },
            required: ['name', 'atmosphere', 'dramaticPurpose'],
          },
        },
        toneComparables: { type: 'array', items: { type: 'string' } },
        seasonArc: { type: 'string' },
      },
      required: ['worldPremise', 'worldRules', 'keyLocations', 'toneComparables', 'seasonArc'],
    },
  });
}

export async function runEditorialCoverArtTool(params: {
  title: string;
  genre: string;
  tone: string;
  logline: string;
  artDirectionPrompt: string;
  palette: string;
  userId?: string | null;
}): Promise<{ svgMarkup: string; artNotes: string }> {
  const agent = loadRostrAgent('character-director');
  const systemInstruction = compileAgentPrompt(agent);

  const paletteSwatches: Record<string, string> = {
    'parchment-indigo': 'Background #F5F0E6, primary #1E3A5F, secondary #8C6D46, ink #181715',
    'noir-slate': 'Background #14181F, primary #D9C9B4, secondary #3E5266, ink #FAF8F4',
    'ivory-oxblood': 'Background #FAF6EE, primary #7C2327, secondary #2B2A28, ink #181715',
    'forest-linen': 'Background #F3F1EA, primary #1F4536, secondary #9E7B47, ink #181715',
  };

  const result = await generateStructuredJson<{ svgMarkup: string; artNotes: string }>({
    systemInstruction,
    thinkingLevel: 'low',
    prompt: `Design an original, gallery-grade minimalist editorial cover illustration as a clean standalone SVG (viewBox="0 0 600 800", width="600", height="800") for:
Title: ${params.title}
Genre & Tone: ${params.genre}, ${params.tone}
Logline: ${params.logline}
Visual Direction: ${params.artDirectionPrompt || 'Architectural printmaking motif inspired by the story'}
Color Palette: ${paletteSwatches[params.palette] || paletteSwatches['parchment-indigo']}

Rules for svgMarkup:
- Do NOT include any <text> elements or words inside the SVG (the studio overlays crisp Fraunces book typography separately).
- Do NOT include <script>, event handlers, or external image URLs.
- Use rich layered geometric shapes, clean SVG <path>, <circle>, <rect>, <line>, and subtle <linearGradient> or <radialGradient> definitions so it looks like a Criterion Collection or Penguin Classics linocut art print.
- Keep the top 28% calm and open for title typography, placing the main symbolic artwork in the middle and lower thirds.`,
    schema: {
      type: 'object',
      properties: {
        svgMarkup: { type: 'string' },
        artNotes: { type: 'string' },
      },
      required: ['svgMarkup', 'artNotes'],
    },
  });

  // Strict server-side SVG sanitization to prevent any unsafe tags or handlers
  let cleanSvg = (result.svgMarkup || '').trim();
  cleanSvg = cleanSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');

  if (!cleanSvg.startsWith('<svg')) {
    cleanSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800"><rect width="600" height="800" fill="#F5F0E6"/><circle cx="300" cy="460" r="170" fill="#1E3A5F" opacity="0.9"/><circle cx="300" cy="460" r="110" fill="none" stroke="#FAF8F4" stroke-width="2"/><line x1="80" y1="670" x2="520" y2="670" stroke="#181715" stroke-width="1.5"/></svg>`;
  }

  return {
    svgMarkup: cleanSvg,
    artNotes: result.artNotes || 'Custom editorial cover illustration.',
  };
}

export async function runChapterDraftTool(params: {
  project: StoryProject;
  chapterNumber: number;
  beatHint?: string;
  revisionNotes?: string;
  requireApproval?: boolean;
  userId?: string | null;
}): Promise<{ status: 'awaiting_approval' | 'completed'; chapter: Chapter; approval?: StagedDraftApproval }> {
  const entitlement = checkAgentEntitlement({
    agentSlug: 'manuscript-writer',
    toolName: 'draft_book_chapter',
    userId: params.userId,
  });
  if (!entitlement.allowed) throw new Error(entitlement.reason || 'Action not permitted.');

  const agent = loadRostrAgent('manuscript-writer');
  const systemInstruction = compileAgentPrompt(agent);

  const charContext = params.project.characters
    .map((c) => `${c.name} (${c.role}): goal="${c.goal}", flaw="${c.flaw}", voice="${c.voiceNotes}"`)
    .join('\n');
  const outlineContext = params.project.outline
    .map((b, i) => `${i + 1}. [${b.act}] ${b.title}: ${b.summary}`)
    .join('\n');
  const previousSummary = params.project.chapters
    .slice(-2)
    .map((ch) => `Chapter ${ch.number} (${ch.title}): ${ch.summary}`)
    .join('\n');

  const draft = await generateStructuredJson<{
    title: string;
    summary: string;
    content: string;
  }>({
    systemInstruction,
    thinkingLevel: 'low',
    prompt: `Write Chapter ${params.chapterNumber} of "${params.project.title}".
Logline: ${params.project.logline}
Genre & Tone: ${params.project.genre} / ${params.project.tone}
Characters:\n${charContext || 'Use strong original characters.'}
Story Outline:\n${outlineContext || params.project.premise}
Previous Chapters:\n${previousSummary || 'This is the opening chapter.'}
Target Beat Focus: ${params.beatHint || `Advance Beat ${params.chapterNumber} naturally`}
${params.revisionNotes ? `Writer Revision Notes (MUST follow carefully): ${params.revisionNotes}` : ''}

Write a rich, immersive, literary chapter (650–950 words) separated into crisp paragraphs with double newlines. Do not include the chapter number heading inside content.`,
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        summary: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['title', 'summary', 'content'],
    },
  });

  const chapter: Chapter = {
    id: `ch_${params.chapterNumber}_${crypto.randomUUID().slice(0, 6)}`,
    number: params.chapterNumber,
    title: draft.title,
    summary: draft.summary,
    content: draft.content,
    status: params.requireApproval !== false ? 'draft' : 'approved',
  };

  if (params.requireApproval !== false) {
    const approval: StagedDraftApproval = {
      approvalId: `apr_${crypto.randomUUID().slice(0, 10)}`,
      agentSlug: 'manuscript-writer',
      toolName: 'draft_book_chapter',
      friendlyTitle: `Review Chapter ${chapter.number}: ${chapter.title}`,
      summary: chapter.summary,
      payload: chapter,
      createdAt: new Date().toISOString(),
    };
    stagedApprovals.set(approval.approvalId, approval);
    return { status: 'awaiting_approval', chapter, approval };
  }

  return { status: 'completed', chapter };
}

export async function runScreenplaySceneTool(params: {
  project: StoryProject;
  sceneNumber: number;
  sceneGoal?: string;
  revisionNotes?: string;
  requireApproval?: boolean;
  userId?: string | null;
}): Promise<{
  status: 'awaiting_approval' | 'completed';
  scene: ScreenplayScene;
  approval?: StagedDraftApproval;
}> {
  const entitlement = checkAgentEntitlement({
    agentSlug: 'manuscript-writer',
    toolName: 'format_screenplay_scene',
    userId: params.userId,
  });
  if (!entitlement.allowed) throw new Error(entitlement.reason || 'Action not permitted.');

  const repo = loadSagAftraRepository();
  const agent = loadRostrAgent('manuscript-writer');
  const systemInstruction = compileAgentPrompt(
    agent,
    `Screenplay Format Rules: ${JSON.stringify(repo.screenplayStandards)}`
  );

  const charContext = params.project.characters
    .map((c) => `${c.name.toUpperCase()} (${c.role}): voice="${c.voiceNotes}"`)
    .join('\n');

  const draft = await generateStructuredJson<{
    heading: string;
    location: string;
    timeOfDay: string;
    summary: string;
    estimatedPages: number;
    blocks: {
      type: 'slugline' | 'action' | 'character' | 'parenthetical' | 'dialogue' | 'transition';
      text: string;
    }[];
  }>({
    systemInstruction,
    thinkingLevel: 'low',
    prompt: `Write Scene ${params.sceneNumber} of the screenplay "${params.project.title}".
Logline: ${params.project.logline}
Genre & Tone: ${params.project.genre} / ${params.project.tone}
Cast:\n${charContext || 'Create vivid named characters.'}
Scene Goal: ${params.sceneGoal || `Dramatize scene ${params.sceneNumber} from the story outline with sharp subtext.`}
${params.revisionNotes ? `Writer Revision Notes (MUST follow carefully): ${params.revisionNotes}` : ''}

Start blocks with the slugline block (uppercase INT./EXT. LOCATION - TIME), followed by crisp visual action paragraphs and sharp character dialogue exchanges (12–22 structured blocks, approx 1.5–3 pages).`,
    schema: {
      type: 'object',
      properties: {
        heading: { type: 'string' },
        location: { type: 'string' },
        timeOfDay: { type: 'string' },
        summary: { type: 'string' },
        estimatedPages: { type: 'number' },
        blocks: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                enum: ['slugline', 'action', 'character', 'parenthetical', 'dialogue', 'transition'],
              },
              text: { type: 'string' },
            },
            required: ['type', 'text'],
          },
        },
      },
      required: ['heading', 'location', 'timeOfDay', 'summary', 'estimatedPages', 'blocks'],
    },
  });

  const scene: ScreenplayScene = {
    id: `sc_${params.sceneNumber}_${crypto.randomUUID().slice(0, 6)}`,
    sceneNumber: params.sceneNumber,
    heading: draft.heading.toUpperCase(),
    location: draft.location,
    timeOfDay: draft.timeOfDay,
    summary: draft.summary,
    estimatedPages: Math.max(0.5, Math.min(8, Number(draft.estimatedPages) || 2)),
    blocks: (draft.blocks || []).map((b, i) => ({
      id: `blk_${i + 1}_${crypto.randomUUID().slice(0, 5)}`,
      type: b.type,
      text: b.text,
    })),
    status: params.requireApproval !== false ? 'draft' : 'approved',
  };

  if (params.requireApproval !== false) {
    const approval: StagedDraftApproval = {
      approvalId: `apr_${crypto.randomUUID().slice(0, 10)}`,
      agentSlug: 'manuscript-writer',
      toolName: 'format_screenplay_scene',
      friendlyTitle: `Review Scene ${scene.sceneNumber}: ${scene.heading}`,
      summary: scene.summary,
      payload: scene,
      createdAt: new Date().toISOString(),
    };
    stagedApprovals.set(approval.approvalId, approval);
    return { status: 'awaiting_approval', scene, approval };
  }

  return { status: 'completed', scene };
}

export async function runProductionPacketTool(params: {
  project: StoryProject;
  revisionNotes?: string;
  requireApproval?: boolean;
  userId?: string | null;
}): Promise<{
  status: 'awaiting_approval' | 'completed';
  productionPlan: ProductionPlan;
  approval?: StagedDraftApproval;
}> {
  const entitlement = checkAgentEntitlement({
    agentSlug: 'sag-aftra-producer',
    toolName: 'compile_production_packet',
    userId: params.userId,
  });
  if (!entitlement.allowed) throw new Error(entitlement.reason || 'Action not permitted.');

  const repo = loadSagAftraRepository();
  const agent = loadRostrAgent('sag-aftra-producer');
  const current = params.project.productionPlan;

  const classification = classifySagAftraTier({
    totalBudget: current.totalBudget,
    estimatedRuntimeMinutes: current.estimatedRuntimeMinutes,
    distributionType: current.distributionType,
    shootDays: current.shootDays,
    principalCastCount: current.principalCastCount,
  });

  const systemInstruction = compileAgentPrompt(
    agent,
    `Selected SAG-AFTRA Agreement: ${JSON.stringify(classification.agreement)}
AI & Digital Replica Guidelines: ${JSON.stringify(repo.aiConsentGuidelines)}
Signatory Checklist: ${JSON.stringify(repo.signatoryChecklist)}`
  );

  const generated = await generateStructuredJson<{
    executiveSummary: string;
    scheduleMilestones: { phase: string; duration: string; focus: string }[];
  }>({
    systemInstruction,
    thinkingLevel: 'low',
    prompt: `Build an investor-ready Production & Development Plan for "${params.project.title}".
Logline: ${params.project.logline}
Format & Distribution: ${current.distributionType}
Target Budget: $${current.totalBudget.toLocaleString()}
Estimated Shoot Days: ${current.shootDays}
Principal Cast Size: ${current.principalCastCount}
Matched SAG-AFTRA Tier: ${classification.agreement.name} (${classification.agreement.payTerms})
Estimated Principal Scale Wages: $${classification.estimatedCastScaleTotal.toLocaleString()} + P&H ($${classification.estimatedPensionHealth.toLocaleString()})
${params.revisionNotes ? `Producer Notes: ${params.revisionNotes}` : ''}

Provide a clear 2-paragraph Executive Development & Compliance Summary and 5 structured production phases (Development, Pre-Production & Signatory Filing, Principal Photography, Post-Production & AI/VFX Compliance, Delivery & Festival/Distribution).`,
    schema: {
      type: 'object',
      properties: {
        executiveSummary: { type: 'string' },
        scheduleMilestones: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              phase: { type: 'string' },
              duration: { type: 'string' },
              focus: { type: 'string' },
            },
            required: ['phase', 'duration', 'focus'],
          },
        },
      },
      required: ['executiveSummary', 'scheduleMilestones'],
    },
  });

  const productionPlan: ProductionPlan = {
    ...current,
    recommendedAgreementId: classification.agreement.id,
    recommendedAgreementName: classification.agreement.name,
    estimatedCastScaleTotal: classification.estimatedCastScaleTotal,
    estimatedPensionHealth: classification.estimatedPensionHealth,
    executiveSummary: generated.executiveSummary,
    scheduleMilestones: generated.scheduleMilestones,
    aiConsentChecklist: repo.aiConsentGuidelines.map((g) => ({
      id: g.id,
      title: g.title,
      requirement: g.requiredAction,
      completed: false,
    })),
    signatorySteps: repo.signatoryChecklist,
    status: params.requireApproval !== false ? 'draft' : 'approved',
  };

  if (params.requireApproval !== false) {
    const approval: StagedDraftApproval = {
      approvalId: `apr_${crypto.randomUUID().slice(0, 10)}`,
      agentSlug: 'sag-aftra-producer',
      toolName: 'compile_production_packet',
      friendlyTitle: `Review Production Plan (${classification.agreement.code})`,
      summary: `Matched to ${classification.agreement.name} with estimated cast scale + 22% P&H and full AI Digital Replica checklist.`,
      payload: productionPlan,
      createdAt: new Date().toISOString(),
    };
    stagedApprovals.set(approval.approvalId, approval);
    return { status: 'awaiting_approval', productionPlan, approval };
  }

  return { status: 'completed', productionPlan };
}
