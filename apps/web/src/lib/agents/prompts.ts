// prompts/<agent>.md loader (03 §5): frontmatter agent / version / model_env / temperature + the system prompt body.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export type Prompt = { agent: string; version: string; modelEnv: string; temperature: number; system: string };

export function repoRoot(start = process.cwd()): string {
  let dir = start;
  for (let i = 0; i < 6; i++) {
    if (existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error('repo root (pnpm-workspace.yaml) not found');
}

export function parsePrompt(text: string): Prompt {
  const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error('prompt file needs a --- frontmatter block');
  const fm = Object.fromEntries(m[1]!.split('\n').map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
  if (!fm.agent || !fm.version || !fm.model_env) throw new Error('frontmatter needs agent, version, model_env');
  return { agent: fm.agent, version: fm.version, modelEnv: fm.model_env, temperature: fm.temperature ? Number(fm.temperature) : 0, system: m[2]!.trim() };
}

const cache = new Map<string, Prompt>();
export function loadPrompt(agent: string): Prompt {
  const hit = cache.get(agent);
  if (hit) return hit;
  const p = parsePrompt(readFileSync(path.join(repoRoot(), 'prompts', `${agent}.md`), 'utf8'));
  if (p.agent !== agent) throw new Error(`prompts/${agent}.md declares agent ${p.agent}`);
  cache.set(agent, p);
  return p;
}
