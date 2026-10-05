// The one place that talks to the model API. Tests pass a fixed-response LlmCall instead (no network).
// images: optional base64 pictures sent before the text (vision agents such as the plate detector)
export type LlmRequest = { model: string; system: string; user: string; temperature: number; maxTokens: number; images?: { mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }[] };
export type LlmResponse = { text: string; inputTokens: number; outputTokens: number };
export type LlmCall = (req: LlmRequest) => Promise<LlmResponse>;

export class LlmNotConfigured extends Error {}

// Anthropic Messages API over fetch (no SDK). Key and model come from env only (CLAUDE.md, 00 §3).
export const anthropicCall: LlmCall = async (req) => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new LlmNotConfigured('ANTHROPIC_API_KEY is not set');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: req.model,
      max_tokens: req.maxTokens,
      temperature: req.temperature,
      system: req.system,
      messages: [{ role: 'user', content: req.images?.length ? [...req.images.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.mediaType, data: i.data } })), { type: 'text', text: req.user }] : req.user }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string };
  };
  if (!res.ok) throw new Error(`anthropic HTTP ${res.status}: ${json.error?.message ?? ''}`.trim());
  return {
    text: (json.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join(''),
    inputTokens: json.usage?.input_tokens ?? 0,
    outputTokens: json.usage?.output_tokens ?? 0,
  };
};

// Model output -> JSON value. Accepts a bare object or one fenced ```json block; anything else is a parse failure.
export function parseJsonOutput(text: string): unknown {
  const t = text.trim();
  const fenced = t.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/);
  return JSON.parse(fenced ? fenced[1]! : t);
}
