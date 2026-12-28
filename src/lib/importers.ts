/**
 * Bring existing work into Stori. Runs entirely in the browser: the file is not uploaded.
 * Manuscripts (.docx .txt .md) become chapters; scripts (.fountain .fdx) become scenes.
 */
import type { Chapter, ScreenplayBlock, ScreenplayBlockType, ScreenplayScene } from '../types/stori';

export interface ImportResult {
  title: string;
  chapters: Chapter[];
  scenes: ScreenplayScene[];
}

const MAX_BYTES = 5 * 1024 * 1024;
const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 10)}`;

const HEADING = /^(?:#{1,3}\s+\S.*|(?:chapter|part)\s+[\w-]+\b.{0,80}|prologue|epilogue)$/i;

export function parseManuscript(text: string): Chapter[] {
  const sections: { title: string; lines: string[] }[] = [];
  let current: { title: string; lines: string[] } = { title: '', lines: [] };
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (HEADING.test(line.trim())) {
      sections.push(current);
      current = { title: line.trim().replace(/^#+\s*/, ''), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  sections.push(current);
  return sections
    .map((s) => ({ title: s.title, content: s.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() }))
    .filter((s) => s.content)
    .map((s, i) => ({
      id: uid('ch'),
      number: i + 1,
      title: s.title || (i === 0 ? 'Opening' : `Chapter ${i + 1}`),
      summary: s.content.slice(0, 160),
      content: s.content,
      status: 'draft' as const,
    }));
}

function toScenes(blocks: { type: ScreenplayBlockType; text: string }[]): ScreenplayScene[] {
  const groups: ScreenplayBlock[][] = [];
  for (const b of blocks) {
    if (b.type === 'slugline' || !groups.length) groups.push([]);
    groups[groups.length - 1].push({ id: uid('blk'), ...b });
  }
  return groups.map((group, i) => {
    const heading = group[0].type === 'slugline' ? group[0].text.toUpperCase() : 'OPENING';
    const [place, ...time] = heading.replace(/^(INT\.?\/EXT|I\/E|INT|EXT|EST)[.\s]+/i, '').split(/\s+-\s+/);
    const chars = group.reduce((n, b) => n + b.text.length, 0);
    return {
      id: uid('sc'),
      sceneNumber: i + 1,
      heading,
      summary: (group.find((b) => b.type === 'action')?.text || heading).slice(0, 160),
      location: place || heading,
      timeOfDay: time.pop() || 'DAY',
      estimatedPages: Math.max(0.1, Math.round((chars / 1800) * 10) / 10),
      blocks: group,
      status: 'draft' as const,
    };
  });
}

const SLUG = /^(?:INT\.?\/EXT|I\/E|INT|EXT|EST)[.\s]/i;

export function parseFountain(text: string): ScreenplayScene[] {
  let lines = text.replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').split('\n');
  // Skip the title page ("Title: ...") if there is one.
  if (/^(title|credit|author|source|draft date|contact):/i.test(lines[0] || '')) {
    const end = lines.findIndex((l) => !l.trim());
    lines = end >= 0 ? lines.slice(end + 1) : [];
  }
  const blocks: { type: ScreenplayBlockType; text: string }[] = [];
  let inDialogue = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) {
      inDialogue = false;
      continue;
    }
    if (inDialogue) {
      blocks.push({ type: line.startsWith('(') ? 'parenthetical' : 'dialogue', text: line });
    } else if (SLUG.test(line) || /^\.[^.]/.test(line)) {
      blocks.push({ type: 'slugline', text: line.replace(/^\./, '') });
    } else if (/^>/.test(line) || /^[A-Z ]+TO:$/.test(line)) {
      blocks.push({ type: 'transition', text: line.replace(/^>\s*|\s*<$/g, '') });
    } else if (line === line.toUpperCase() && /[A-Z]/.test(line) && !lines[i - 1]?.trim() && lines[i + 1]?.trim()) {
      blocks.push({ type: 'character', text: line.replace(/\s*\^$/, '') });
      inDialogue = true;
    } else {
      blocks.push({ type: 'action', text: line.replace(/^!/, '') });
    }
  }
  return toScenes(blocks);
}

const FDX_TYPES: Record<string, ScreenplayBlockType> = {
  'Scene Heading': 'slugline',
  Action: 'action',
  Character: 'character',
  Parenthetical: 'parenthetical',
  Dialogue: 'dialogue',
  Transition: 'transition',
};

export function parseFdx(xml: string): ScreenplayScene[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('That Final Draft file could not be read.');
  const blocks = [...doc.querySelectorAll('FinalDraft > Content > Paragraph')]
    .map((p) => ({
      type: FDX_TYPES[p.getAttribute('Type') || ''] || ('action' as const),
      text: [...p.querySelectorAll(':scope > Text')].map((t) => t.textContent || '').join('').trim(),
    }))
    .filter((b) => b.text);
  return toScenes(blocks);
}

export async function importDraft(file: File): Promise<ImportResult> {
  if (file.size > MAX_BYTES) throw new Error('That file is over 5 MB. Split it and import the parts.');
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const result: ImportResult = { title: file.name.replace(/\.[^.]+$/, '').slice(0, 120), chapters: [], scenes: [] };
  if (ext === 'docx') {
    const mammoth = await import('mammoth'); // loaded only when needed
    result.chapters = parseManuscript((await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value);
  } else if (ext === 'txt' || ext === 'md') {
    result.chapters = parseManuscript(await file.text());
  } else if (ext === 'fountain') {
    result.scenes = parseFountain(await file.text());
  } else if (ext === 'fdx') {
    result.scenes = parseFdx(await file.text());
  } else {
    throw new Error('Choose a .docx, .txt, .md, .fountain or .fdx file.');
  }
  if (!result.chapters.length && !result.scenes.length) throw new Error('No text was found in that file.');
  return result;
}
