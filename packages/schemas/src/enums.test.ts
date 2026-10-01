import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DB_ENUMS, DIMENSIONS_GLOBAL, DIMENSIONS_KR, CLAIM_DIMENSION } from './enums';

const dataModel = readFileSync(
  new URL('../../../docs/02_DATA_MODEL.md', import.meta.url),
  'utf8',
);

function parseDocEnums(markdown: string): Record<string, string[]> {
  const section = markdown.split('## 2. Enum')[1]?.split('## 3.')[0];
  if (!section) throw new Error('02_DATA_MODEL.md §2 not found');
  const out: Record<string, string[]> = {};
  for (const m of section.matchAll(/create type (\w+) as enum \(([\s\S]*?)\);/g)) {
    const [, name, body] = m;
    out[name!] = [...body!.matchAll(/'([A-Z0-9_]+)'/g)].map((v) => v[1]!);
  }
  return out;
}

describe('DB enums match docs/02_DATA_MODEL.md §2', () => {
  const docEnums = parseDocEnums(dataModel);

  it('has the same set of enum types (21)', () => {
    expect(Object.keys(docEnums)).toHaveLength(21);
    expect(Object.keys(DB_ENUMS).sort()).toEqual(Object.keys(docEnums).sort());
  });

  for (const [name, values] of Object.entries(DB_ENUMS)) {
    it(`${name} values and order match`, () => {
      expect([...values]).toEqual(docEnums[name]);
    });
  }
});

describe('dimension groups (00_DECISIONS §4)', () => {
  it('GLOBAL and KR partition claim_dimension', () => {
    expect([...DIMENSIONS_GLOBAL, ...DIMENSIONS_KR].sort()).toEqual([...CLAIM_DIMENSION].sort());
    expect(DIMENSIONS_GLOBAL.some((d) => (DIMENSIONS_KR as readonly string[]).includes(d))).toBe(false);
  });
});
