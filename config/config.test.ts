import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVENT_NAME } from '@carlens/schemas';
import { AGENT_LIMITS } from './agents';
import { ANALYTICS } from './analytics';
import { LINT_PHRASES } from './lint-phrases';
import { BLOCK_RIGHTS, PUBLISH_GATES } from './publish-gates';

const decisions = readFileSync(new URL('../docs/00_DECISIONS.md', import.meta.url), 'utf8');

// Returns the value cell of the decisions table row whose key is `key`
// (optionally followed by a "(D-xx)" tag). The last match wins so that the
// "Session 0 결정" section overrides earlier rows.
function decision(key: string): string {
  const rows = [...decisions.matchAll(/^\| ([A-Z0-9_]+)(?: \([^)]*\))? \| ([^|]+) \|/gm)]
    .filter((m) => m[1] === key);
  const last = rows.at(-1);
  if (!last) throw new Error(`DECISION_NEEDED: ${key} not found in 00_DECISIONS.md`);
  return last[2]!.trim();
}

const num = (key: string) => Number(decision(key));
const numbersIn = (key: string) => [...decision(key).matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));

describe('config/agents.ts matches 00_DECISIONS §3', () => {
  it.each([
    ['MAX_RETRIES', AGENT_LIMITS.MAX_RETRIES],
    ['MAX_AGENT_CALLS_PER_SOURCE', AGENT_LIMITS.MAX_AGENT_CALLS_PER_SOURCE],
    ['MAX_INPUT_CHARS', AGENT_LIMITS.MAX_INPUT_CHARS],
    ['CHUNK_CHARS', AGENT_LIMITS.CHUNK_CHARS],
    ['MATCH_CONFIDENCE_THRESHOLD', AGENT_LIMITS.MATCH_CONFIDENCE_THRESHOLD],
    ['COST_ALERT_USD_PER_SOURCE', AGENT_LIMITS.COST_ALERT_USD_PER_SOURCE],
    ['LLM_TEMPERATURE_EXTRACT', AGENT_LIMITS.TEMPERATURE_EXTRACT],
    ['LLM_TEMPERATURE_WRITE', AGENT_LIMITS.TEMPERATURE_WRITE],
  ] as const)('%s', (key, value) => {
    expect(value).toBe(num(key));
  });
});

describe('config/publish-gates.ts matches 00_DECISIONS §5', () => {
  it.each([
    ['MIN_INDEPENDENT_SOURCES', PUBLISH_GATES.MIN_INDEPENDENT_SOURCES],
    ['MIN_COUNTRIES', PUBLISH_GATES.MIN_COUNTRIES],
    ['MIN_FACT_VERIFIED_RATIO', PUBLISH_GATES.MIN_FACT_VERIFIED_RATIO],
    ['EVIDENCE_COVERAGE', PUBLISH_GATES.EVIDENCE_COVERAGE],
    ['MAPPING_COVERAGE', PUBLISH_GATES.MAPPING_COVERAGE],
  ] as const)('%s', (key, value) => {
    expect(value).toBe(num(key));
  });

  it('REQUIRE_KR_DELTA_SECTION', () => {
    expect(String(PUBLISH_GATES.REQUIRE_KR_DELTA_SECTION)).toBe(decision('REQUIRE_KR_DELTA_SECTION'));
  });

  it('STALE_FACT_DAYS (warn, update)', () => {
    expect([PUBLISH_GATES.STALE_FACT_DAYS_WARN, PUBLISH_GATES.STALE_FACT_DAYS_UPDATE]).toEqual(
      numbersIn('STALE_FACT_DAYS'),
    );
  });

  it('BLOCK_RIGHTS', () => {
    const v = decision('BLOCK_RIGHTS');
    expect(v).toMatch(new RegExp(`${BLOCK_RIGHTS.BLOCKED[0]} → 차단`));
    expect(v).toMatch(new RegExp(`${BLOCK_RIGHTS.NEEDS_HUMAN[0]} → 사람 확인`));
  });
});

describe('config/lint-phrases.ts matches 00_DECISIONS D-02', () => {
  it('LINT_PHRASES', () => {
    const phrases = [...decision('LINT_PHRASES').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect([...LINT_PHRASES]).toEqual(phrases);
  });
});

describe('config/analytics.ts matches 00_DECISIONS §8', () => {
  it('EVENTS', () => {
    expect(decision('EVENTS').split(',').map((s) => s.trim())).toEqual([...EVENT_NAME]);
    expect(ANALYTICS.EVENTS).toBe(EVENT_NAME);
  });

  it('EVENT_RETENTION_MONTHS', () => {
    expect(ANALYTICS.EVENT_RETENTION_MONTHS).toBe(num('EVENT_RETENTION_MONTHS'));
  });

  it('EVENT_RATE_LIMIT', () => {
    expect([ANALYTICS.RATE_LIMIT_PER_IP_PER_MINUTE, ANALYTICS.RATE_LIMIT_PER_SESSION_PER_HOUR]).toEqual(
      numbersIn('EVENT_RATE_LIMIT'),
    );
  });

  it('LOVABLE_EVENT_EXCEPTION (D-121): the single allowed origin and channel_ref equal the decision row', () => {
    const row = decision('LOVABLE_EVENT_EXCEPTION');
    expect(row).toContain(ANALYTICS.CROSS_ORIGIN_EVENT_ORIGIN);
    expect(row).toContain(`"${ANALYTICS.CROSS_ORIGIN_CHANNEL_REF}"`);
    expect(ANALYTICS.CROSS_ORIGIN_EVENT_ORIGIN).toBe('https://chagugyeong.lovable.app');
  });

  it('SESSION_ID cookie lifetime is 1 year', () => {
    expect(decision('SESSION_ID')).toContain('1년');
    expect(ANALYTICS.SESSION_COOKIE_MAX_AGE_DAYS).toBe(365);
  });
});
