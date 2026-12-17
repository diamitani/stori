/**
 * Stori Resources library: articles, templates and product docs stored as Markdown in
 * knowledge/resources/{articles,templates,docs}/*.md.
 *
 * The same files power three things:
 *   1. The public Resources pages on the website (/api/resources).
 *   2. Template downloads (.md files writers fill in).
 *   3. Retrieval for the Showrunner agent (BM25 keyword search over section chunks), so
 *      agent answers cite real, reviewed material instead of guessing.
 *
 * To add a resource, drop a new .md file in the right folder. Frontmatter format:
 *
 *   ---
 *   title: How to Write a Logline
 *   category: Story Craft
 *   summary: One sentence shown on cards.
 *   tags: logline, pitching
 *   updated: 2026-12-16
 *   source: Label shown to readers | https://example.com/page
 *   ---
 */
import fs from 'fs';
import path from 'path';
import type { ResourceDocument, ResourceKind, ResourceSummary } from '../../src/types/stori.ts';

const ROOT = path.resolve(process.cwd(), 'knowledge', 'resources');
const FOLDERS: Record<string, ResourceKind> = { articles: 'article', templates: 'template', docs: 'doc' };

interface Chunk {
  slug: string;
  heading: string;
  text: string;
  tokens: string[];
}

let cache: { docs: ResourceDocument[]; chunks: Chunk[]; df: Map<string, number>; avgLen: number } | null = null;

const STOPWORDS = new Set(
  'a an and are as at be but by for from has have how i if in into is it its of on or our so that the their them then there these this to was we what when where which who why will with you your do does can should my me'.split(
    ' '
  )
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map((t) => (t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t));
}

function parseFrontmatter(raw: string): { meta: Record<string, string[]>; body: string } {
  const meta: Record<string, string[]> = {};
  if (!raw.startsWith('---')) return { meta, body: raw };
  const end = raw.indexOf('\n---', 3);
  if (end < 0) return { meta, body: raw };
  for (const line of raw.slice(3, end).split('\n')) {
    const m = line.match(/^([a-zA-Z]+):\s*(.*)$/);
    if (!m) continue;
    (meta[m[1]] ||= []).push(m[2].trim());
  }
  return { meta, body: raw.slice(end + 4).replace(/^\s*\n/, '') };
}

function load() {
  if (cache) return cache;
  const docs: ResourceDocument[] = [];
  for (const [folder, kind] of Object.entries(FOLDERS)) {
    const dir = path.join(ROOT, folder);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const { meta, body } = parseFrontmatter(raw);
      const words = body.split(/\s+/).length;
      docs.push({
        slug: file.replace(/\.md$/, ''),
        kind,
        title: meta.title?.[0] || file,
        summary: meta.summary?.[0] || '',
        category: meta.category?.[0] || 'General',
        tags: (meta.tags?.[0] || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        readingMinutes: Math.max(1, Math.round(words / 230)),
        updated: meta.updated?.[0] || '',
        sources: (meta.source || [])
          .map((s) => {
            const [label, url] = s.split('|').map((x) => x.trim());
            return { label, url };
          })
          .filter((s) => s.label && /^https:\/\//.test(s.url || '')),
        body,
      });
    }
  }

  const chunks: Chunk[] = [];
  for (const d of docs) {
    const sections = d.body.split(/\n(?=#{2,3}\s)/);
    for (const section of sections) {
      const heading = section.match(/^#{2,3}\s+(.+)/)?.[1]?.trim() || d.title;
      const text = section.trim();
      if (text.length < 40) continue;
      chunks.push({
        slug: d.slug,
        heading,
        text,
        tokens: tokenize(`${d.title} ${d.title} ${d.tags.join(' ')} ${heading} ${text}`),
      });
    }
  }
  const df = new Map<string, number>();
  for (const c of chunks) for (const t of new Set(c.tokens)) df.set(t, (df.get(t) || 0) + 1);
  const avgLen = chunks.reduce((s, c) => s + c.tokens.length, 0) / Math.max(1, chunks.length);

  cache = { docs, chunks, df, avgLen };
  return cache;
}

function summarize(d: ResourceDocument): ResourceSummary {
  const { body: _body, ...rest } = d;
  return rest;
}

export function listResources(kind?: ResourceKind): ResourceSummary[] {
  return load()
    .docs.filter((d) => !kind || d.kind === kind)
    .map(summarize);
}

export function getResource(slug: string): ResourceDocument | null {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  return load().docs.find((d) => d.slug === slug) || null;
}

export interface SearchHit {
  slug: string;
  title: string;
  kind: ResourceKind;
  heading: string;
  excerpt: string;
  score: number;
}

/** BM25 over section chunks. Good, fast, dependency-free retrieval for a curated library. */
export function searchResources(query: string, limit = 5, kind?: ResourceKind): SearchHit[] {
  const { docs, chunks, df, avgLen } = load();
  const q = tokenize(query);
  if (q.length === 0) return [];
  const N = chunks.length;
  const k1 = 1.4;
  const b = 0.75;

  const scored = chunks
    .map((c) => {
      const doc = docs.find((d) => d.slug === c.slug)!;
      if (kind && doc.kind !== kind) return null;
      const tf = new Map<string, number>();
      for (const t of c.tokens) tf.set(t, (tf.get(t) || 0) + 1);
      let score = 0;
      for (const term of q) {
        const f = tf.get(term) || 0;
        if (!f) continue;
        const idf = Math.log(1 + (N - (df.get(term) || 0) + 0.5) / ((df.get(term) || 0) + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * c.tokens.length) / avgLen)));
      }
      return score > 0 ? { c, doc, score } : null;
    })
    .filter((x): x is { c: Chunk; doc: ResourceDocument; score: number } => x !== null)
    .sort((a, b2) => b2.score - a.score);

  const seen = new Set<string>();
  const hits: SearchHit[] = [];
  for (const { c, doc, score } of scored) {
    const key = `${c.slug}#${c.heading}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({
      slug: c.slug,
      title: doc.title,
      kind: doc.kind,
      heading: c.heading,
      excerpt: c.text.replace(/\s+/g, ' ').slice(0, 900),
      score: Math.round(score * 100) / 100,
    });
    if (hits.length >= limit) break;
  }
  return hits;
}
