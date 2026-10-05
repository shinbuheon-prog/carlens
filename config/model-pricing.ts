// MODEL_PRICING_USD (D-11): USD per 1M tokens, base input/output (no prompt caching used by carlens agents).
// Source: https://platform.claude.com/docs/en/about-claude/pricing (Anthropic official), checked 2026-10-03.
// A model ID not listed here -> workflow_runs.cost_usd = null and the admin screen shows "단가 미등록".
export const MODEL_PRICING_SOURCE = { url: 'https://platform.claude.com/docs/en/about-claude/pricing', checked: '2026-10-03' } as const;

export const MODEL_PRICING_USD: Record<string, { input: number; output: number }> = {
  'claude-fable-5-1': { input: 10, output: 50 },
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-4-5': { input: 1, output: 5 },
  'claude-haiku-4-5-20251001': { input: 1, output: 5 },
  'offline-session': { input: 0, output: 0 }, // D-100: Claude Code session under the Max subscription, no API spend
};

export function costUsd(modelId: string, inputTokens: number, outputTokens: number): number | null {
  const p = MODEL_PRICING_USD[modelId];
  if (!p) return null;
  return Math.round(((inputTokens * p.input + outputTokens * p.output) / 1_000_000) * 10_000) / 10_000;
}
