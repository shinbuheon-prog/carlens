import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ReviewMarket } from '@carlens/schemas';

const dir = new URL('./synthetic/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.md'));

function frontmatter(text: string): Record<string, string> {
  const block = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  if (!block) throw new Error('missing frontmatter');
  return Object.fromEntries(
    block.split(/\r?\n/).map((line) => {
      const i = line.indexOf(':');
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
  );
}

describe('synthetic review fixtures (CLAUDE.md rule 7)', () => {
  const docs = files.map((f) => ({ file: f, fm: frontmatter(readFileSync(new URL(f, dir), 'utf8')) }));

  it('has 4 reviews: 2 en, 2 ko', () => {
    expect(docs).toHaveLength(4);
    expect(docs.filter((d) => d.fm.language === 'en')).toHaveLength(2);
    expect(docs.filter((d) => d.fm.language === 'ko')).toHaveLength(2);
  });

  it('covers both V1 generations', () => {
    expect(new Set(docs.map((d) => d.fm.generation_slug))).toEqual(new Set(['g60', 'w214']));
  });

  it.each(files)('%s is marked synthetic in name and fields', (file) => {
    const { fm } = docs.find((d) => d.file === file)!;
    expect(file.startsWith('synthetic_')).toBe(true);
    expect(fm.synthetic).toBe('true');
    expect(fm.fixture_id).toBe(file.replace(/\.md$/, ''));
    expect(fm.publisher).toMatch(/^SYNTHETIC /);
    expect(fm.reviewer).toMatch(/^SYNTHETIC /);
    expect(new URL(fm.canonical_url!).hostname.endsWith('.invalid')).toBe(true);
    expect(ReviewMarket.safeParse(fm.market_code).success).toBe(true);
  });
});
