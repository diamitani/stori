/**
 * Guided workflow: the structured, step-by-step path from idea to finished, protected,
 * pitch-ready project. Each task links to the guide that explains how to do it well and to
 * a ready-made Showrunner prompt.
 *
 * A task is "done" when either:
 *   - the writer marked it (stored in project.workflow), or
 *   - Stori can see it in the project itself (the `auto` check), e.g. a logline under 35 words.
 *
 * Shared by the browser (checklist UI) and the server (Showrunner keeps work on track).
 * Pure TypeScript with no imports beyond types, so it runs anywhere.
 */
import type { EvaluatedWorkflow, ProjectFormat, StoryProject, WorkflowStatus } from '../types/stori';

interface TaskDef {
  key: string;
  title: string;
  /** Why this step matters, in one sentence. */
  why: string;
  /** What "done" looks like. */
  doneWhen: string;
  /** Resource slugs (articles/templates) that explain the step. */
  guides: string[];
  /** Prompt to hand to Showrunner. */
  prompt: string;
  auto?: (p: StoryProject) => boolean;
}

interface StageDef {
  key: string;
  title: string;
  tasks: TaskDef[];
}

// ------------------------------------------------------------------ helpers

function words(text: string | undefined | null): number {
  return (text || '').trim().split(/\s+/).filter(Boolean).length;
}

function hasThreeActs(p: StoryProject): boolean {
  const acts = new Set((p.outline || []).map((b) => b.act));
  return acts.has('Act I') && acts.has('Act II') && acts.has('Act III');
}

function developedCharacters(p: StoryProject, min: number): boolean {
  return (p.characters || []).filter((c) => c.goal?.trim() && c.flaw?.trim()).length >= min;
}

function hasProductionPlan(p: StoryProject): boolean {
  return Boolean(p.productionPlan?.executiveSummary?.trim());
}

// ------------------------------------------------------------------ shared tasks

const LOGLINE: TaskDef = {
  key: 'logline',
  title: 'Write a logline under 35 words',
  why: 'Agents, producers and readers decide in one sentence whether to keep reading.',
  doneWhen: 'One sentence naming the protagonist, the inciting incident, the goal and the stakes.',
  guides: ['how-to-write-a-logline', 'logline-worksheet'],
  prompt: 'Critique my logline against the logline guide and propose a stronger version under 35 words.',
  auto: (p) => {
    const n = words(p.logline);
    return n >= 10 && n <= 35;
  },
};

const OUTLINE: TaskDef = {
  key: 'outline',
  title: 'Outline all three acts',
  why: 'A beat-level outline catches structural problems before they cost you months of drafting.',
  doneWhen: 'Beats in Act I, Act II and Act III, each with clear stakes.',
  guides: ['three-act-structure-beat-by-beat', 'beat-sheet-template'],
  prompt: 'Review my outline beat by beat and propose fixes for any sagging middle or missing turning points.',
  auto: hasThreeActs,
};

const CHARACTERS: TaskDef = {
  key: 'characters',
  title: 'Profile your lead characters',
  why: 'Characters with a clear goal and flaw drive the plot, so it is not just a list of events.',
  doneWhen: 'At least two characters, each with a goal, a flaw and an arc.',
  guides: ['character-profile-template'],
  prompt: 'Review my characters. Who lacks a clear goal, flaw or arc? Propose improvements.',
  auto: (p) => developedCharacters(p, 2),
};

const SYNOPSIS: TaskDef = {
  key: 'synopsis',
  title: 'Write a one-page synopsis',
  why: 'Most submissions ask for a synopsis that reveals the ending.',
  doneWhen: 'A synopsis of 80+ words covering the beginning, the middle and the ending.',
  guides: ['synopsis-template'],
  prompt: 'Fill the synopsis template for this project.',
  auto: (p) => words(p.synopsis) >= 80,
};

const COPYRIGHT: TaskDef = {
  key: 'copyright',
  title: 'Register your copyright',
  why: 'Registration is what lets you sue for statutory damages if your work is copied.',
  doneWhen: 'Registered with the U.S. Copyright Office (and the WGA Registry for scripts, if you like).',
  guides: ['copyright-for-writers'],
  prompt: 'Explain what I need to register the copyright for this project and when I should do it.',
};

const ONE_PAGE_PITCH: TaskDef = {
  key: 'one-page-pitch',
  title: 'Create a one-page pitch',
  why: 'It is the leave-behind that gets forwarded after every meeting.',
  doneWhen: 'A one-page document with the logline, hook, comparables and who you are.',
  guides: ['one-page-pitch-template'],
  prompt: 'Fill the one-page pitch template for this project.',
};

// ------------------------------------------------------------------ per format

const WORKFLOWS: Record<ProjectFormat, StageDef[]> = {
  manuscript: [
    { key: 'develop', title: 'Develop', tasks: [LOGLINE, OUTLINE, CHARACTERS] },
    {
      key: 'write',
      title: 'Write',
      tasks: [
        {
          key: 'draft-chapters',
          title: 'Draft your opening chapters',
          why: 'Agents request the first chapters, so they must be your strongest pages.',
          doneWhen: 'At least three chapters with prose.',
          guides: ['three-act-structure-beat-by-beat'],
          prompt: 'Draft the next chapter following my outline.',
          auto: (p) => (p.chapters || []).filter((c) => words(c.content) > 0).length >= 3,
        },
        {
          key: 'approve-chapters',
          title: 'Review and approve every draft',
          why: 'Nothing AI-assisted should reach a reader without your edit and approval.',
          doneWhen: 'Every chapter is marked approved.',
          guides: [],
          prompt: 'Which chapters still need my review, and what should I look for in each?',
          auto: (p) => (p.chapters || []).length > 0 && p.chapters.every((c) => c.status === 'approved'),
        },
        {
          key: 'health-check',
          title: 'Run a manuscript health check',
          why: 'Readability, dialogue balance and overused words are easy to fix once you can see them.',
          doneWhen: 'You reviewed the analytics report and noted fixes.',
          guides: [],
          prompt: 'Analyze my manuscript and tell me the top three things to fix.',
        },
      ],
    },
    { key: 'revise', title: 'Revise', tasks: [SYNOPSIS] },
    {
      key: 'protect',
      title: 'Protect & pitch',
      tasks: [
        COPYRIGHT,
        {
          key: 'query-letter',
          title: 'Write your query letter',
          why: 'The query is how a literary agent first meets your book.',
          doneWhen: 'A one-page query: hook, book details, bio and personalization.',
          guides: ['how-to-write-a-query-letter', 'query-letter-template'],
          prompt: 'Fill the query letter template for this project.',
        },
        ONE_PAGE_PITCH,
      ],
    },
  ],
  screenplay: [
    { key: 'develop', title: 'Develop', tasks: [LOGLINE, { ...OUTLINE, title: 'Build your beat sheet' }, CHARACTERS] },
    {
      key: 'write',
      title: 'Write',
      tasks: [
        {
          key: 'draft-scenes',
          title: 'Draft your scenes',
          why: 'Pages are the job. Everything else is preparation.',
          doneWhen: 'At least three scenes drafted in screenplay format.',
          guides: ['screenplay-format-essentials'],
          prompt: 'Draft the next scene following my beat sheet.',
          auto: (p) => (p.scenes || []).filter((s) => (s.blocks || []).length > 0).length >= 3,
        },
        {
          key: 'format-check',
          title: 'Check industry formatting',
          why: 'Format mistakes signal "amateur" to a reader within a page.',
          doneWhen: 'Sluglines, action, dialogue and transitions follow the standard.',
          guides: ['screenplay-format-essentials'],
          prompt: 'Check my scenes against screenplay format essentials and list any problems.',
        },
        {
          key: 'feature-length',
          title: 'Reach feature length (90–120 pages)',
          why: 'Most features land between 90 and 120 pages. Far outside that raises eyebrows.',
          doneWhen: 'Estimated page count of 90 or more.',
          guides: ['screenplay-format-essentials'],
          prompt: 'Estimate my page count and suggest where to expand or cut.',
          auto: (p) => (p.scenes || []).reduce((n, s) => n + (s.estimatedPages || 0), 0) >= 90,
        },
        {
          key: 'approve-scenes',
          title: 'Review and approve every scene',
          why: 'Nothing AI-assisted should reach a reader without your edit and approval.',
          doneWhen: 'Every scene is marked approved.',
          guides: [],
          prompt: 'Which scenes still need my review, and what should I look for in each?',
          auto: (p) => (p.scenes || []).length > 0 && p.scenes.every((s) => s.status === 'approved'),
        },
      ],
    },
    { key: 'protect', title: 'Protect & pitch', tasks: [COPYRIGHT, SYNOPSIS, ONE_PAGE_PITCH] },
  ],
  production: [
    {
      key: 'plan',
      title: 'Plan',
      tasks: [
        LOGLINE,
        {
          key: 'budget',
          title: 'Build a budget top sheet',
          why: 'Your budget decides your union agreement, your cast and your schedule.',
          doneWhen: 'A total budget with above- and below-the-line estimates.',
          guides: ['indie-film-budget-basics', 'indie-film-budget-top-sheet'],
          prompt: 'Fill the indie film budget top sheet for this project.',
          auto: (p) => hasProductionPlan(p) && (p.productionPlan.totalBudget || 0) > 0,
        },
        {
          key: 'agreement',
          title: 'Pick your SAG-AFTRA agreement',
          why: 'The agreement sets your performer rates and paperwork.',
          doneWhen: 'You know which low-budget agreement fits your budget and distribution.',
          guides: ['sag-aftra-low-budget-agreements-explained'],
          prompt: 'Which SAG-AFTRA agreement fits my budget and distribution plan, and why?',
          auto: (p) => hasProductionPlan(p) && Boolean(p.productionPlan.recommendedAgreementName?.trim()),
        },
        { ...CHARACTERS, key: 'cast-list', title: 'Break down your cast', guides: ['character-profile-template'] },
      ],
    },
    {
      key: 'compliance',
      title: 'Compliance',
      tasks: [
        {
          key: 'ai-consent',
          title: 'Complete digital-replica consent',
          why: 'Any AI use of a performer’s voice or likeness needs informed consent first.',
          doneWhen: 'Every item on the consent checklist is complete.',
          guides: ['ai-digital-replicas-consent-for-indie-productions', 'digital-replica-consent-checklist'],
          prompt: 'Walk me through the digital replica consent checklist for this production.',
          auto: (p) => {
            const list = p.productionPlan?.aiConsentChecklist || [];
            return list.length > 0 && list.every((i) => i.completed);
          },
        },
        {
          key: 'signatory',
          title: 'Start the SAG-AFTRA signatory process',
          why: 'Signatory paperwork takes weeks, so start it well before your shoot.',
          doneWhen: 'Application submitted through the SAG-AFTRA Production Center.',
          guides: ['sag-aftra-low-budget-agreements-explained'],
          prompt: 'List the signatory steps I need to take and when to start each one.',
        },
      ],
    },
    {
      key: 'schedule',
      title: 'Schedule',
      tasks: [
        {
          key: 'milestones',
          title: 'Map pre-production to delivery',
          why: 'A dated plan keeps crew, cast and money moving together.',
          doneWhen: 'At least three schedule milestones.',
          guides: ['indie-film-budget-basics'],
          prompt: 'Build my production plan with schedule milestones.',
          auto: (p) => (p.productionPlan?.scheduleMilestones || []).length >= 3,
        },
        {
          key: 'approve-plan',
          title: 'Approve the production plan',
          why: 'An approved plan is the single source of truth for your team.',
          doneWhen: 'Production plan marked approved.',
          guides: [],
          prompt: 'Review my production plan and tell me what is missing before I approve it.',
          auto: (p) => p.productionPlan?.status === 'approved' && hasProductionPlan(p),
        },
      ],
    },
    { key: 'package', title: 'Package', tasks: [{ ...COPYRIGHT, title: 'Secure chain of title' }, ONE_PAGE_PITCH] },
  ],
  'series-bible': [
    {
      key: 'develop',
      title: 'Develop',
      tasks: [
        LOGLINE,
        {
          key: 'world',
          title: 'Define the world and its rules',
          why: 'Rules make every episode feel like the same show.',
          doneWhen: 'A world premise and at least three world rules.',
          guides: ['how-to-build-a-series-bible', 'series-bible-template'],
          prompt: 'Review my series world and rules and propose what is missing.',
          auto: (p) => Boolean(p.seriesBible?.worldPremise?.trim()) && (p.seriesBible?.worldRules || []).length >= 3,
        },
        { ...CHARACTERS, title: 'Build your ensemble', doneWhen: 'At least three characters with goals and flaws.', auto: (p) => developedCharacters(p, 3) },
        {
          key: 'locations',
          title: 'Establish key locations',
          why: 'Recurring locations anchor the budget and the audience.',
          doneWhen: 'At least two locations, each with a dramatic purpose.',
          guides: ['how-to-build-a-series-bible'],
          prompt: 'Suggest key recurring locations and the dramatic purpose of each.',
          auto: (p) => (p.seriesBible?.keyLocations || []).length >= 2,
        },
      ],
    },
    {
      key: 'arc',
      title: 'Season & pilot',
      tasks: [
        {
          key: 'season-arc',
          title: 'Write the season arc',
          why: 'Buyers want to know where season one ends and why season two exists.',
          doneWhen: 'A season arc summary.',
          guides: ['how-to-build-a-series-bible'],
          prompt: 'Draft a season arc for my series.',
          auto: (p) => words(p.seriesBible?.seasonArc) >= 20,
        },
        { ...OUTLINE, key: 'pilot-outline', title: 'Outline the pilot' },
      ],
    },
    {
      key: 'package',
      title: 'Package',
      tasks: [
        {
          key: 'comparables',
          title: 'Choose tone comparables',
          why: 'Comparables tell a buyer in seconds where your show sits.',
          doneWhen: 'At least two comparable shows or films.',
          guides: ['how-to-build-a-series-bible'],
          prompt: 'Suggest tone comparables for my series and explain each choice.',
          auto: (p) => (p.seriesBible?.toneComparables || []).length >= 2,
        },
        ONE_PAGE_PITCH,
        COPYRIGHT,
      ],
    },
  ],
};

// ------------------------------------------------------------------ evaluation

export function evaluateWorkflow(project: StoryProject): EvaluatedWorkflow {
  const format: ProjectFormat = WORKFLOWS[project.primaryFormat] ? project.primaryFormat : 'manuscript';
  const manual = project.workflow || {};
  let done = 0;
  let total = 0;
  let next: EvaluatedWorkflow['next'] = null;

  const stages = WORKFLOWS[format].map((stage) => {
    const tasks = stage.tasks.map((t) => {
      const override = manual[t.key];
      const autoDone = t.auto ? safe(() => t.auto!(project)) : false;
      const status: WorkflowStatus = override?.status || (autoDone ? 'done' : 'todo');
      const source: 'manual' | 'auto' | 'none' = override ? 'manual' : autoDone ? 'auto' : 'none';
      total += 1;
      if (status === 'done' || status === 'skipped') done += 1;
      const evaluated = {
        key: t.key,
        stage: stage.key,
        title: t.title,
        why: t.why,
        doneWhen: t.doneWhen,
        guides: t.guides,
        prompt: t.prompt,
        status,
        source,
        autoDetectable: Boolean(t.auto),
        notes: override?.notes || '',
      };
      if (!next && status !== 'done' && status !== 'skipped') next = { ...evaluated, stageTitle: stage.title };
      return evaluated;
    });
    const stageDone = tasks.filter((t) => t.status === 'done' || t.status === 'skipped').length;
    return { key: stage.key, title: stage.title, tasks, done: stageDone, total: tasks.length };
  });

  const current = stages.find((s) => s.done < s.total) || stages[stages.length - 1];
  return {
    format,
    stages,
    done,
    total,
    percent: total ? Math.round((done / total) * 100) : 0,
    currentStage: current.title,
    next,
  };
}

/** Short plain-text summary for the agent's system prompt. */
export function summarizeWorkflow(project: StoryProject): string {
  const wf = evaluateWorkflow(project);
  const open = wf.stages
    .flatMap((s) => s.tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress').map((t) => `${s.title}: ${t.title} [${t.key}]`))
    .slice(0, 4);
  return [
    `Workflow (${wf.format}): ${wf.done}/${wf.total} steps done (${wf.percent}%). Current stage: ${wf.currentStage}.`,
    open.length ? `Next open steps:\n- ${open.join('\n- ')}` : 'All workflow steps are complete.',
  ].join('\n');
}

function safe(fn: () => boolean): boolean {
  try {
    return fn();
  } catch {
    return false;
  }
}
