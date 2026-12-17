/**
 * Deterministic manuscript + screenplay analytics.
 *
 * IMPORTANT: `analyzeStoryWorkspace` must stay fully self-contained (no imports, no helpers
 * outside its body). The Agent37 sandbox runner ships its source code to the sandbox with
 * Function.prototype.toString(), and local mode calls it directly, so both paths produce
 * identical numbers.
 */

export interface StoryAnalytics {
  manuscript: {
    chapters: { number: number; title: string; words: number; dialogueShare: number }[];
    totalWords: number;
    avgSentenceWords: number;
    fleschReadingEase: number;
    dialogueShare: number;
    adverbsPer1000: number;
    overusedWords: { word: string; count: number }[];
  };
  screenplay: {
    scenes: number;
    estimatedPages: number;
    dialogueShare: number;
    linesByCharacter: { character: string; lines: number }[];
  };
  notes: string[];
}

export function analyzeStoryWorkspace(input: {
  chapters: { number: number; title: string; content: string }[];
  scenes: { blocks: { type: string; text: string }[]; estimatedPages: number }[];
}): StoryAnalytics {
  const STOP = new Set(
    'the a an and or but of to in on at for with as by from that this it its is was were be been are he she they his her their them i you we me my your our not no so if then than there here what which who when where how all any some into out up down over just like had has have do did does would could should will can one'.split(
      ' '
    )
  );
  const words = (t: string) => (t.match(/[A-Za-z’'-]+/g) || []).map((w) => w.toLowerCase());
  const sentences = (t: string) => t.split(/[.!?]+["”’)]*\s+/).filter((s) => s.trim().length > 0);
  const syllables = (w: string) => {
    const s = w.toLowerCase().replace(/[^a-z]/g, '');
    if (s.length <= 3) return 1;
    const groups = s.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
    return Math.max(1, groups ? groups.length : 1);
  };
  const dialogueWords = (t: string) => {
    const quoted = t.match(/["“][^"”]+["”]/g) || [];
    return quoted.reduce((n, q) => n + words(q).length, 0);
  };
  const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

  const allText = input.chapters.map((c) => c.content || '').join('\n\n');
  const allWords = words(allText);
  const totalWords = allWords.length;
  const sentenceCount = Math.max(1, sentences(allText).length);
  const syllableCount = allWords.reduce((n, w) => n + syllables(w), 0);
  const avgSentenceWords = totalWords ? totalWords / sentenceCount : 0;
  const flesch = totalWords
    ? 206.835 - 1.015 * avgSentenceWords - 84.6 * (syllableCount / Math.max(1, totalWords))
    : 0;
  const adverbs = allWords.filter((w) => w.length > 4 && w.endsWith('ly')).length;

  const freq = new Map<string, number>();
  for (const w of allWords) {
    if (w.length < 4 || STOP.has(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  const overusedWords = [...freq.entries()]
    .filter(([, c]) => totalWords > 0 && c / totalWords > 0.004 && c >= 5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));

  const chapters = input.chapters.map((c) => {
    const w = words(c.content || '').length;
    return {
      number: c.number,
      title: c.title,
      words: w,
      dialogueShare: w ? round(dialogueWords(c.content || '') / w, 2) : 0,
    };
  });

  let dialogueBlocks = 0;
  let actionBlocks = 0;
  const lines = new Map<string, number>();
  for (const scene of input.scenes) {
    for (const block of scene.blocks || []) {
      if (block.type === 'dialogue') dialogueBlocks += words(block.text).length;
      if (block.type === 'action') actionBlocks += words(block.text).length;
      if (block.type === 'character') {
        const name = block.text.replace(/\(.*?\)/g, '').trim().toUpperCase();
        lines.set(name, (lines.get(name) || 0) + 1);
      }
    }
  }
  const estimatedPages = input.scenes.reduce((n, s) => n + (Number(s.estimatedPages) || 0), 0);

  const notes: string[] = [];
  const longChapters = chapters.filter((c) => c.words > 6000);
  if (longChapters.length) notes.push(`${longChapters.length} chapter(s) run over 6,000 words — consider splitting.`);
  if (totalWords && avgSentenceWords > 24) notes.push('Average sentence length is high (24+ words); vary rhythm with shorter lines.');
  if (totalWords && adverbs / totalWords > 0.012) notes.push('Adverb density is above 12 per 1,000 words; prefer stronger verbs.');
  if (overusedWords.length) notes.push(`Most repeated content words: ${overusedWords.slice(0, 3).map((o) => o.word).join(', ')}.`);
  const sceneDialogue = dialogueBlocks + actionBlocks ? dialogueBlocks / (dialogueBlocks + actionBlocks) : 0;
  if (input.scenes.length && sceneDialogue > 0.75) notes.push('Screenplay pages are dialogue-heavy (75%+); look for moments to show instead of tell.');
  if (!totalWords && !input.scenes.length) notes.push('No drafted chapters or scenes yet — draft one to get analytics.');

  return {
    manuscript: {
      chapters,
      totalWords,
      avgSentenceWords: round(avgSentenceWords),
      fleschReadingEase: round(flesch),
      dialogueShare: totalWords ? round(dialogueWords(allText) / totalWords, 2) : 0,
      adverbsPer1000: totalWords ? round((adverbs / totalWords) * 1000) : 0,
      overusedWords,
    },
    screenplay: {
      scenes: input.scenes.length,
      estimatedPages: round(estimatedPages),
      dialogueShare: round(sceneDialogue, 2),
      linesByCharacter: [...lines.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([character, n]) => ({ character, lines: n })),
    },
    notes,
  };
}
