/**
 * Showrunner — Stori's vertical AI agent for writers and indie producers.
 *
 * A plan → act → observe loop. On every step the model returns structured JSON choosing
 * either a tool call or a final answer. This works identically on every provider behind
 * Vercel AI Gateway and on Gemini, because it only needs JSON-schema output.
 *
 * Guardrails:
 *   - MAX_STEPS tool calls per run, MAX_GENERATIVE expensive specialist calls per run.
 *   - Project changes are proposals / review-gate approvals, never silent writes.
 *   - Industry facts must come from the library or deterministic tools, and are cited.
 *   - Every run is logged (steps, tokens, model) to stori_agent_runs for audit + evals.
 */
import crypto from 'crypto';
import type {
  AgentChatMessage,
  AgentReply,
  AgentStep,
  StoryProject,
  UsageSnapshot,
} from '../../src/types/stori.ts';
import { listSkills } from '../skills/registry.ts';
import { generateStructuredJson, getAiProviderStatus, withLlmUsage, type LlmUsage } from '../ai/llm.ts';
import { getSupabaseAdmin } from '../supabase/client.ts';
import { AGENT_TOOLS, TOOL_BY_NAME, type ToolContext } from './tools.ts';
import { summarizeWorkflow } from '../../src/lib/workflow.ts';
import { createDocument, listAssets } from '../workspace/store.ts';

const MAX_STEPS = 6;
const MAX_GENERATIVE = 2;

interface Decision {
  thought: string;
  action: 'call_tool' | 'respond';
  tool: string;
  tool_input_json: string;
  response: string;
}

const DECISION_SCHEMA = {
  type: 'object',
  properties: {
    thought: { type: 'string', description: 'Brief private reasoning about the next step.' },
    action: { type: 'string', enum: ['call_tool', 'respond'] },
    tool: { type: 'string', enum: [...AGENT_TOOLS.map((t) => t.name), 'none'] },
    tool_input_json: { type: 'string', description: 'JSON object string with the tool input, or "{}".' },
    response: { type: 'string', description: 'Final answer to the writer in Markdown when action is respond, else "".' },
  },
  required: ['thought', 'action', 'tool', 'tool_input_json', 'response'],
};

function projectSnapshot(p: StoryProject) {
  return JSON.stringify({
    id: p.id,
    title: p.title,
    format: p.primaryFormat,
    genre: p.genre,
    tone: p.tone,
    premise: p.premise.slice(0, 600),
    logline: p.logline,
    themes: p.themes,
    outlineBeats: p.outline.length,
    characters: p.characters.map((c) => `${c.name} (${c.role})`),
    chaptersDrafted: p.chapters.map((c) => `${c.number}. ${c.title}`),
    scenesWritten: p.scenes.length,
    hasSeriesBible: Boolean(p.seriesBible?.worldPremise),
    production: {
      budget: p.productionPlan.totalBudget,
      distribution: p.productionPlan.distributionType,
      shootDays: p.productionPlan.shootDays,
      agreement: p.productionPlan.recommendedAgreementName || null,
    },
  });
}

function systemPrompt(project: StoryProject, writerName: string | null, files: string) {
  const tools = AGENT_TOOLS.map(
    (t) => `- ${t.name}${t.generative ? ' [specialist, costs 1 action]' : ''}: ${t.description}\n  input: ${t.input}`
  ).join('\n');

  return `You are Showrunner, Stori's AI development partner for novelists, screenwriters and independent producers.
You combine a development executive's story instincts with a line producer's practical knowledge.

${writerName ? `You are working with ${writerName}.` : 'The writer is browsing as a guest.'}

CURRENT PROJECT (snapshot):
${projectSnapshot(project)}

GUIDED WORKFLOW (the structured path this project follows):
${summarizeWorkflow(project)}

UPLOADED FILES:
${files}

SKILLS (load with use_skill when one fits the request):
${listSkills().map((s) => `- ${s.id}: ${s.description}`).join('\n')}

TOOLS:
${tools}

HOW TO WORK
1. Decide what the writer actually needs. Small talk or a quick opinion needs no tools.
2. For craft, publishing, copyright, union, budgeting or AI-consent questions: search_resources (and read_resource if needed) BEFORE answering, then cite the resource titles you used.
3. For anything about SAG-AFTRA tiers or rates: use classify_sag_aftra. Never quote rates from memory.
4. Use specialist tools only when the writer asks for new material or clearly benefits from it. At most ${MAX_GENERATIVE} specialist calls per turn.
5. You never change the project yourself. Specialist output becomes a proposal or a review-gate draft; tell the writer it is waiting for their approval.
6. When unsure about a fact, say so and point to the official source listed in the resource.
7. You are not a lawyer or accountant. For contracts, rights and tax, give general information and recommend a qualified professional.
8. Keep the writer on the guided workflow. When they ask what to do next, seem stuck, or jump far ahead, name the next open step, why it matters and the guide to follow (get_workflow has the detail).
9. Documents you create with fill_template are saved to a signed-in writer's workspace automatically; say so.

ANSWER STYLE
- Warm, direct, specific to THIS project. Use the writer's character names and beats.
- Markdown with short paragraphs and lists. End with one concrete next step.
- Return ONE JSON decision per step.`;
}

function transcript(messages: AgentChatMessage[]) {
  return messages
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'WRITER' : 'SHOWRUNNER'}: ${m.content.slice(0, 4000)}`)
    .join('\n\n');
}

function safeJson(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function runShowrunner(params: {
  messages: AgentChatMessage[];
  project: StoryProject;
  userId: string | null;
  writerName: string | null;
  remainingActions: number;
}): Promise<Omit<AgentReply, 'usage'> & { actionUnits: number }> {
  const runId = `run_${crypto.randomUUID().slice(0, 12)}`;
  const ctx: ToolContext = {
    project: params.project,
    userId: params.userId,
    citations: new Map(),
    proposals: [],
    documents: [],
    approvals: [],
  };
  const steps: AgentStep[] = [];
  const scratchpad: string[] = [];
  const usage: LlmUsage[] = [];
  let generativeCalls = 0;
  let reply = '';

  const generativeBudget = Math.max(0, Math.min(MAX_GENERATIVE, params.remainingActions - 1));
  let files = params.userId ? 'None uploaded.' : 'Guest: file storage needs a free account.';
  if (params.userId) {
    try {
      const assets = await listAssets(params.userId, params.project.id);
      if (assets.length) files = assets.slice(0, 15).map((f) => `- ${f.fileName} (${f.kind})`).join('\n');
    } catch {
      files = 'Unavailable right now.';
    }
  }
  const system = systemPrompt(params.project, params.writerName, files);

  await withLlmUsage(
    (u) => usage.push(u),
    async () => {
      for (let step = 0; step < MAX_STEPS + 1; step += 1) {
        const forceAnswer = step === MAX_STEPS;
        const decision = await generateStructuredJson<Decision>({
          systemInstruction: system,
          schema: DECISION_SCHEMA,
          schemaName: 'showrunner_decision',
          maxTokens: 3000,
          prompt: `CONVERSATION:\n${transcript(params.messages)}\n\nWORK SO FAR THIS TURN:\n${
            scratchpad.join('\n\n') || '(none yet)'
          }\n\nSpecialist calls left this turn: ${generativeBudget - generativeCalls}.${
            forceAnswer ? '\nYou must now respond to the writer (action "respond").' : ''
          }\nReturn your next decision.`,
        });

        if (decision.action === 'respond' || forceAnswer || !TOOL_BY_NAME.has(decision.tool)) {
          reply = decision.response?.trim() || '';
          break;
        }

        const tool = TOOL_BY_NAME.get(decision.tool)!;
        const input = safeJson(decision.tool_input_json);
        const started = Date.now();

        if (tool.generative && generativeCalls >= generativeBudget) {
          const note =
            generativeBudget === 0
              ? 'No AI actions left today for specialist tools.'
              : `Specialist limit reached for this turn (${MAX_GENERATIVE}).`;
          steps.push({ tool: tool.name, label: tool.label, input, ok: false, summary: note, durationMs: 0 });
          scratchpad.push(`Step ${step + 1}: ${tool.name} BLOCKED — ${note} Answer with what you have.`);
          continue;
        }
        if (tool.generative) generativeCalls += 1;

        try {
          const result = await tool.run(input, ctx);
          steps.push({ tool: tool.name, label: tool.label, input, ok: result.ok, summary: result.summary, durationMs: Date.now() - started });
          scratchpad.push(
            `Step ${step + 1}: called ${tool.name} ${JSON.stringify(input)}\nOBSERVATION:\n${result.observation.slice(0, 3500)}`
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Tool failed.';
          steps.push({ tool: tool.name, label: tool.label, input, ok: false, summary: message.slice(0, 200), durationMs: Date.now() - started });
          scratchpad.push(`Step ${step + 1}: ${tool.name} FAILED — ${message.slice(0, 300)}`);
        }
      }
    }
  );

  if (!reply) {
    reply = steps.length
      ? 'I finished the work above — review the results below and tell me what to adjust.'
      : 'Tell me a little more about what you are working on and I will take it from there.';
  }

  // Save generated documents to the writer's workspace so nothing is lost.
  if (params.userId) {
    for (const doc of ctx.documents) {
      try {
        const saved = await createDocument(params.userId, params.project.id, {
          title: doc.title,
          body: doc.markdown,
          kind: doc.templateSlug ? 'template' : 'agent',
          templateSlug: doc.templateSlug || null,
        });
        doc.savedDocumentId = saved.id;
      } catch (err) {
        console.error('[showrunner] could not save document:', err instanceof Error ? err.message : err);
      }
    }
  }

  const status = await getAiProviderStatus();
  const model = usage.reduce(
    (acc, u) => ({
      provider: u.provider,
      model: u.model,
      inputTokens: acc.inputTokens + u.inputTokens,
      outputTokens: acc.outputTokens + u.outputTokens,
    }),
    { provider: status.provider, model: status.model, inputTokens: 0, outputTokens: 0 }
  );

  const result = {
    runId,
    reply,
    steps,
    citations: [...ctx.citations.values()],
    proposals: ctx.proposals,
    documents: ctx.documents,
    approvals: ctx.approvals,
    model,
    actionUnits: 1 + generativeCalls,
  };

  void logRun(params, result);
  return result;
}

async function logRun(
  params: { messages: AgentChatMessage[]; project: StoryProject; userId: string | null },
  result: Omit<AgentReply, 'usage'> & { actionUnits: number }
) {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  const isUuid = params.userId && /^[0-9a-f-]{36}$/i.test(params.userId);
  await admin
    .from('stori_agent_runs')
    .insert({
      id: result.runId,
      user_id: isUuid ? params.userId : null,
      project_id: params.project.id.slice(0, 80),
      user_message: params.messages[params.messages.length - 1]?.content.slice(0, 4000) || '',
      reply: result.reply.slice(0, 20000),
      steps: result.steps,
      citations: result.citations,
      provider: result.model.provider,
      model: result.model.model,
      input_tokens: result.model.inputTokens,
      output_tokens: result.model.outputTokens,
      action_units: result.actionUnits,
    })
    .then(
      () => undefined,
      () => undefined
    );
}

export type { UsageSnapshot };
