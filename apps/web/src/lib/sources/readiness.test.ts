import { describe, expect, it } from 'vitest';
import { readiness, type ReadinessSource } from './readiness';

const s = (o: Partial<ReadinessSource>): ReadinessSource => ({ status: 'RIGHTS_CHECK', source_type: 'ARTICLE', ingestion_method: 'ARTICLE', rights_status: 'LINK_ONLY', publisher: 'P', country_code: 'US', metadata: { generation_slug: 'syn' }, ...o });

describe('source readiness', () => {
  it('counts usable sources like the rights sheet (distinct publishers, countries) and the work left', () => {
    const [r] = readiness([
      s({ publisher: 'A', country_code: 'US' }),
      s({ publisher: 'A', country_code: 'US', status: 'INGESTED' }), // same publisher: one independent source
      s({ publisher: 'B', country_code: 'KR', source_type: 'VIDEO', ingestion_method: 'MANUAL_NOTE' }),
      s({ publisher: 'C', rights_status: 'RESTRICTED' }),
      s({ publisher: 'D', status: 'NEW', rights_status: 'UNKNOWN' }),
      s({ publisher: 'E', status: 'ARCHIVED' }),
    ], 2, 2);
    expect(r).toMatchObject({ slug: 'syn', total: 6, waitingRights: 1, usable: 3, publishers: 2, countries: 2, articles: 2, videos: 1, collected: 1, notesToWrite: 1, meetsFloor: true });
  });
  it('below the floor, or no floor configured: not met', () => {
    expect(readiness([s({})], 8, 2)[0]!.meetsFloor).toBe(false);
    expect(readiness([s({})], null, null)[0]!.meetsFloor).toBe(false);
  });
});
