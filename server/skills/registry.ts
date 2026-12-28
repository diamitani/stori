/**
 * Skills: short written playbooks in skills/<id>/SKILL.md. The Showrunner sees the list and
 * loads one with use_skill when it fits. Add a folder to add a skill; no code needed.
 */
import fs from 'fs';
import path from 'path';

export interface Skill {
  id: string;
  name: string;
  description: string;
  category: string;
  starter: string; // what the writer "says" when they press Run
  instructions: string;
}

let cache: Skill[] | null = null;

export function listSkills(): Skill[] {
  if (cache) return cache;
  const root = path.join(process.cwd(), 'skills');
  const found: Skill[] = [];
  for (const entry of fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true }) : []) {
    if (!entry.isDirectory()) continue;
    const file = path.join(root, entry.name, 'SKILL.md');
    if (!fs.existsSync(file)) continue;
    const match = fs.readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!match) continue;
    const meta = Object.fromEntries(
      match[1].split('\n').map((line) => {
        const i = line.indexOf(':');
        return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
      })
    );
    found.push({
      id: entry.name,
      name: meta.name || entry.name,
      description: meta.description || '',
      category: meta.category || 'Craft',
      starter: meta.starter || `Use the ${entry.name} skill on my current project.`,
      instructions: match[2].trim(),
    });
  }
  cache = found.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return cache;
}

export const getSkill = (id: string) => listSkills().find((s) => s.id === id) || null;
