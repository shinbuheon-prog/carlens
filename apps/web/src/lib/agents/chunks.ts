// Paragraph-aware chunking (03 §4, 00 §3): the whole text goes in one call up to MAX_INPUT_CHARS; beyond that it is
// split into chunks of at most CHUNK_CHARS on paragraph boundaries (never truncated). Paragraph numbers are kept,
// so PARAGRAPH locators point at the stored snapshot.
import { AGENT_LIMITS } from '../../../../../config/agents';

export type Para = { n: number; text: string; t?: number | null }; // t: second in the video (S14 viewing notes)

const ts = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
export function renderParas(ps: Para[]): string {
  return ps.map((p) => `[${p.n}]${typeof p.t === 'number' ? ` (${ts(p.t)})` : ''} ${p.text}`).join('\n\n');
}

export function chunkParagraphs(ps: Para[], limits: { max: number; chunk: number } = { max: AGENT_LIMITS.MAX_INPUT_CHARS, chunk: AGENT_LIMITS.CHUNK_CHARS }): Para[][] {
  if (renderParas(ps).length <= limits.max) return [ps];
  const out: Para[][] = [];
  let cur: Para[] = [];
  for (const p of ps) {
    // a single paragraph longer than a chunk is split into numbered parts of the same paragraph
    const pieces = p.text.length + 8 > limits.chunk
      ? Array.from({ length: Math.ceil(p.text.length / (limits.chunk - 16)) }, (_, i) => ({ n: p.n, text: p.text.slice(i * (limits.chunk - 16), (i + 1) * (limits.chunk - 16)) }))
      : [p];
    for (const piece of pieces) {
      if (cur.length && renderParas([...cur, piece]).length > limits.chunk) { out.push(cur); cur = []; }
      cur.push(piece);
    }
  }
  if (cur.length) out.push(cur);
  return out;
}
