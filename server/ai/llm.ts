/**
 * Stori model layer.
 *
 * One function for "give me JSON that matches this schema" and one for plain text.
 * It picks the provider at runtime:
 *
 *   1. Vercel AI Gateway (preferred) when AI_GATEWAY_API_KEY (or VERCEL_OIDC_TOKEN on Vercel)
 *      is set. One key reaches Anthropic, OpenAI, Google, etc., with automatic model
 *      fallbacks, spend tracking and observability in the Vercel dashboard.
 *   2. Google Gemini directly when only GEMINI_API_KEY is set (the original setup).
 *
 * Every call reports which provider/model answered and how many tokens it used, so the
 * usage meter and the agent run log can record real cost data.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { GoogleGenAI } from '@google/genai';
import { getVercelOidcToken } from '@vercel/oidc';

const GATEWAY_BASE_URL =
  process.env.AI_GATEWAY_BASE_URL?.trim() ||
  process.env.VERCEL_AI_GATEWAY_URL?.trim() ||
  'https://ai-gateway.vercel.sh/v1';

const DEFAULT_GATEWAY_MODEL = 'anthropic/claude-sonnet-5';
const DEFAULT_GATEWAY_FALLBACKS = ['openai/gpt-6-astra', 'google/gemini-3.1-pro-preview'];
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export interface LlmUsage {
  provider: 'vercel-ai-gateway' | 'gemini';
  model: string;
  inputTokens: number;
  outputTokens: number;
}

// Per-request usage collection (safe under concurrent requests).
const usageStore = new AsyncLocalStorage<(usage: LlmUsage) => void>();

/** Runs `fn` and reports every model call made inside it (including nested tool calls). */
export function withLlmUsage<T>(listener: (usage: LlmUsage) => void, fn: () => Promise<T>): Promise<T> {
  return usageStore.run(listener, fn);
}

function emitUsage(usage: LlmUsage) {
  try {
    usageStore.getStore()?.(usage);
  } catch {
    // Never let metering break a generation.
  }
}

/**
 * The gateway credential. An API key works anywhere. On Vercel no key is needed: each
 * request carries a short-lived OIDC token, so it must be read per call, not cached.
 */
async function gatewayKey(): Promise<string | null> {
  const key = process.env.AI_GATEWAY_API_KEY?.trim() || process.env.VERCEL_AI_GATEWAY_API_KEY?.trim();
  if (key && key.length > 8) return key;
  if (process.env.VERCEL || process.env.VERCEL_OIDC_TOKEN) {
    try {
      return (await getVercelOidcToken()) || null;
    } catch {
      return null;
    }
  }
  return null;
}

function geminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export async function getAiProviderStatus() {
  const gateway = Boolean(await gatewayKey());
  return {
    provider: gateway ? 'vercel-ai-gateway' : geminiKey() ? 'gemini' : 'none',
    model: gateway ? primaryGatewayModel() : DEFAULT_GEMINI_MODEL,
    fallbacks: gateway ? gatewayFallbacks() : [],
    configured: gateway || Boolean(geminiKey()),
  };
}

function primaryGatewayModel(): string {
  return process.env.STORI_AI_MODEL?.trim() || DEFAULT_GATEWAY_MODEL;
}

function gatewayFallbacks(): string[] {
  const raw = process.env.STORI_AI_FALLBACK_MODELS?.trim();
  if (!raw) return DEFAULT_GATEWAY_FALLBACKS;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Pulls a JSON object out of model text even if it was wrapped in ``` fences or prose. */
export function parseJsonLoose<T>(raw: string): T {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1].trim()) as T;
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1)) as T;
    throw new Error('The model returned malformed JSON.');
  }
}

async function gatewayChat(params: {
  systemInstruction: string;
  prompt: string;
  schema?: Record<string, unknown>;
  schemaName?: string;
  maxTokens?: number;
}): Promise<string> {
  const key = await gatewayKey();
  if (!key) throw new Error('Vercel AI Gateway is not configured.');

  const body: Record<string, unknown> = {
    model: primaryGatewayModel(),
    messages: [
      { role: 'system', content: params.systemInstruction },
      { role: 'user', content: params.prompt },
    ],
    max_tokens: params.maxTokens ?? 4096,
    providerOptions: { gateway: { models: gatewayFallbacks() } },
  };
  if (params.schema) {
    body.response_format = {
      type: 'json_schema',
      json_schema: { name: params.schemaName || 'stori_output', schema: params.schema },
    };
  }

  const res = await fetch(`${GATEWAY_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'User-Agent': 'stori-studio',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });

  const data = (await res.json().catch(() => ({}))) as {
    model?: string;
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    error?: { message?: string } | string;
  };
  if (!res.ok) {
    const message =
      typeof data.error === 'string' ? data.error : data.error?.message || `HTTP ${res.status}`;
    // The provider's wording can name our accounts and dashboards: keep it in the server log only.
    console.error(`[ai] gateway ${res.status}: ${message}`);
    throw new Error('The AI writer is unavailable right now. Your work is safe; please try again later.');
  }

  emitUsage({
    provider: 'vercel-ai-gateway',
    model: data.model || primaryGatewayModel(),
    inputTokens: data.usage?.prompt_tokens || 0,
    outputTokens: data.usage?.completion_tokens || 0,
  });

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('The model returned an empty response. Please try again.');
  return text;
}

let cachedGemini: GoogleGenAI | null = null;

function getGemini(): GoogleGenAI {
  const apiKey = geminiKey();
  if (!apiKey) {
    throw new Error(
      'No AI provider is configured. Add AI_GATEWAY_API_KEY (recommended) or GEMINI_API_KEY to your environment.'
    );
  }
  if (!cachedGemini) {
    cachedGemini = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGemini;
}

async function geminiCall(params: {
  systemInstruction: string;
  prompt: string;
  schema?: Record<string, unknown>;
  thinkingLevel?: 'low' | 'medium' | 'high';
}): Promise<string> {
  const ai = getGemini();
  const interaction = await ai.interactions.create({
    model: DEFAULT_GEMINI_MODEL,
    input: params.prompt,
    system_instruction: params.systemInstruction,
    generation_config: params.thinkingLevel ? { thinking_level: params.thinkingLevel } : undefined,
    response_format: params.schema
      ? { type: 'text', mime_type: 'application/json', schema: params.schema }
      : undefined,
    store: false,
  });
  const usage = (interaction as unknown as { usage?: { input_tokens?: number; output_tokens?: number } })
    .usage;
  emitUsage({
    provider: 'gemini',
    model: DEFAULT_GEMINI_MODEL,
    inputTokens: usage?.input_tokens || 0,
    outputTokens: usage?.output_tokens || 0,
  });
  const text = interaction.output_text?.trim();
  if (!text) throw new Error('The model returned an empty response. Please try again.');
  return text;
}

export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  schemaName?: string;
  thinkingLevel?: 'low' | 'medium' | 'high';
  maxTokens?: number;
}): Promise<T> {
  let lastError: unknown;
  const jsonReminder =
    '\n\nRespond with a single JSON object that matches the requested schema. No prose, no code fences.';

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const raw = (await gatewayKey())
        ? await gatewayChat({
            systemInstruction: params.systemInstruction + jsonReminder,
            prompt: params.prompt,
            schema: params.schema,
            schemaName: params.schemaName,
            maxTokens: params.maxTokens,
          })
        : await geminiCall(params);
      return parseJsonLoose<T>(raw);
    } catch (err) {
      lastError = err;
      if (err instanceof Error && /not configured/i.test(err.message)) break;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Unable to reach the AI provider.');
}

export async function generateText(params: {
  systemInstruction: string;
  prompt: string;
  thinkingLevel?: 'low' | 'medium' | 'high';
  maxTokens?: number;
}): Promise<string> {
  return (await gatewayKey()) ? gatewayChat(params) : geminiCall(params);
}
