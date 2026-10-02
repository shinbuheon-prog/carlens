import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The transition table in docs/02_DATA_MODEL.md §6 is the source of truth.
// This test parses that prose/code and checks that every copy agrees with it:
// supabase/seed/state_transitions.csv, migration 0007, and the expected list
// embedded in supabase/tests/030_transition.sql (which drives the 513-combo test).
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

type Row = string; // "entity,from,to,actor"

export function parseDocTransitions(md: string): Row[] {
  const section = md.split('## 6.')[1]?.split('## 7.')[0];
  if (!section) throw new Error('docs/02 §6 not found');
  const out = new Set<Row>();

  for (const part of section.split(/^### /m).slice(1)) {
    const entity = part.split(/\r?\n/)[0]!.trim().toLowerCase();
    const body = part.slice(part.indexOf('\n'));
    const emit = (from: string, to: string, actors: string) => {
      for (const a of actors.split('|')) out.add(`${entity},${from},${to},${a}`);
    };

    // "RIGHTS_CHECK에서 RESTRICTED 판정 시 → ARCHIVED (HUMAN)"
    for (const m of body.matchAll(/([A-Z_]+)에서[^→\n]*→ ([A-Z_]+) \(([A-Z_|]+)\)/g)) {
      emit(m[1]!, m[2]!, m[3]!);
    }

    const segments = [...body.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]!);
    const code = body.match(/```([\s\S]*?)```/)?.[1];
    if (code) {
      for (const line of code.split(/\r?\n/)) segments.push(...line.split(/\s{2,}/));
    }

    // Token walk: "A → B (X|Y) → C (Z)" chains, "A → B (X) | C (Y)" alternatives.
    for (const seg of segments) {
      const tokens = seg.match(/\([A-Z_|]+\)|→|\||[A-Z][A-Z_]+/g) ?? [];
      let from = '';
      let target = '';
      let last = '';
      let mode: 'from' | 'target' | 'done' = 'from';
      for (const t of tokens) {
        if (t === '→') {
          if (mode === 'done') from = last;
          mode = 'target';
        } else if (t === '|') {
          mode = 'target';
        } else if (t.startsWith('(')) {
          emit(from, target, t.slice(1, -1));
          last = target;
          mode = 'done';
        } else if (mode === 'target') {
          target = t;
        } else {
          from = t;
        }
      }
    }
  }
  return [...out].sort();
}

const doc = parseDocTransitions(read('docs/02_DATA_MODEL.md'));

const tuples = (text: string) =>
  [...text.matchAll(/\(\s*'([a-z]+)',\s*'([A-Z_]+)',\s*'([A-Z_]+)',\s*'([A-Z_]+)'\s*\)/g)]
    .map((m) => `${m[1]},${m[2]},${m[3]},${m[4]}`)
    .sort();

describe('transition table copies match docs/02 §6', () => {
  it('parses 34 transitions from the doc', () => {
    expect(doc).toHaveLength(34);
  });

  it('supabase/seed/state_transitions.csv', () => {
    const csv = read('supabase/seed/state_transitions.csv')
      .split(/\r?\n/)
      .slice(1)
      .filter((l) => l.trim() !== '')
      .sort();
    expect(csv).toEqual(doc);
  });

  it('migration 0007_seed_static.sql', () => {
    const block = read('supabase/migrations/0007_seed_static.sql').split('insert into state_transitions')[1]!;
    expect(tuples(block)).toEqual(doc);
  });

  it('expected list in supabase/tests/030_transition.sql', () => {
    const sql = read('supabase/tests/030_transition.sql');
    const block = sql.split('-- BEGIN expected transitions')[1]?.split('-- END expected transitions')[0];
    expect(block).toBeDefined();
    expect(tuples(block!)).toEqual(doc);
  });
});
