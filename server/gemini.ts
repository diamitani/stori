// Kept for backwards compatibility: all model calls now go through server/ai/llm.ts,
// which routes to Vercel AI Gateway when configured and falls back to Gemini.
export { generateStructuredJson, generateText } from './ai/llm.ts';
