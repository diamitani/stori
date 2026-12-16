import { GoogleGenAI } from '@google/genai';

const DEFAULT_TEXT_MODEL = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return cachedClient;
}

export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'low' | 'medium' | 'high';
}): Promise<T> {
  const ai = getClient();
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const interaction = await ai.interactions.create({
        model: DEFAULT_TEXT_MODEL,
        input: params.prompt,
        system_instruction: params.systemInstruction,
        generation_config: params.thinkingLevel
          ? { thinking_level: params.thinkingLevel }
          : undefined,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
        store: false,
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        throw new Error('The story assistant returned an empty response. Please try again.');
      }
      return JSON.parse(raw) as T;
    } catch (err) {
      lastError = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }
  }

  const message =
    lastError instanceof Error ? lastError.message : 'Unable to reach Gemini right now.';
  throw new Error(message);
}

export async function generateText(params: {
  systemInstruction: string;
  prompt: string;
  thinkingLevel?: 'low' | 'medium' | 'high';
}): Promise<string> {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: DEFAULT_TEXT_MODEL,
    input: params.prompt,
    system_instruction: params.systemInstruction,
    generation_config: params.thinkingLevel
      ? { thinking_level: params.thinkingLevel }
      : undefined,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('No output text was returned.');
  }
  return text;
}
