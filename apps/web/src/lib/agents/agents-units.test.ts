import { describe, expect, it } from 'vitest';
import { chunkParagraphs, renderParas } from './chunks';
import { parsePrompt, loadPrompt } from './prompts';
import { parseJsonOutput } from './llm';
import { costUsd, MODEL_PRICING_USD } from '../../../../../config/model-pricing';

describe('chunking (MAX_INPUT_CHARS / CHUNK_CHARS, never truncate)', () => {
  const para = (n: number, len: number) => ({ n, text: 'x'.repeat(len) });
  it('keeps short text in one chunk with paragraph numbers', () => {
    const ps = [para(1, 10), para(2, 10)];
    expect(chunkParagraphs(ps)).toEqual([ps]);
    expect(renderParas(ps)).toBe(`[1] ${'x'.repeat(10)}\n\n[2] ${'x'.repeat(10)}`);
  });
  it('splits on paragraph boundaries when over the limit, losing no text', () => {
    const ps = Array.from({ length: 10 }, (_, i) => para(i + 1, 900));
    const chunks = chunkParagraphs(ps, { max: 5000, chunk: 3000 });
    expect(chunks.length).toBe(4);
    for (const c of chunks) expect(renderParas(c).length).toBeLessThanOrEqual(3000);
    expect(chunks.flat().map((p) => p.n)).toEqual(ps.map((p) => p.n));
  });
  it('a paragraph longer than a chunk is split into parts that keep its number', () => {
    const chunks = chunkParagraphs([para(7, 7000)], { max: 5000, chunk: 3000 });
    expect(chunks.length).toBe(3);
    expect(chunks.flat().every((p) => p.n === 7)).toBe(true);
    expect(chunks.flat().map((p) => p.text).join('').length).toBe(7000);
  });
});

describe('prompts (03 §5)', () => {
  it('reads frontmatter agent / version / model_env / temperature', () => {
    expect(loadPrompt('extractor')).toMatchObject({ agent: 'extractor', version: '1.1.0', modelEnv: 'LLM_MODEL_EXTRACT', temperature: 0 });
    expect(loadPrompt('entity_parser').system).toMatch(/^Identify which vehicle generation/);
    expect(() => parsePrompt('no frontmatter')).toThrow('frontmatter');
  });
});

describe('model output parsing and cost (D-11)', () => {
  it('accepts a bare object or one ```json fence, nothing else', () => {
    expect(parseJsonOutput('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonOutput('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => parseJsonOutput('Here you go: {"a":1}')).toThrow(SyntaxError);
  });
  it('prices per 1M tokens; unknown model -> null', () => {
    expect(costUsd('claude-sonnet-5-5', 1_000_000, 100_000)).toBe(MODEL_PRICING_USD['claude-sonnet-5-5']!.input + MODEL_PRICING_USD['claude-sonnet-5-5']!.output / 10);
    expect(costUsd('not-a-model', 10, 10)).toBeNull();
  });
});
