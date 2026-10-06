// Growth report core (AI-native loop, read-only): data gaps, demand, the growth funnel and the next actions.
// Shared by scripts/ops/growth-report.ts (terminal, /coach) and /admin/growth (screen) so both show the same numbers.
// Reads only; never approves, lists or publishes anything (CLAUDE.md rules 1·2·7, 00 D-88). Plain imports only: the
// script runs this file directly with Node's type stripping.
import type { SupabaseClient } from '@supabase/supabase-js';
import { EVENT_NAME } from '@carlens/schemas';

async function all<T>(q: () => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q();
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export async function computeGrowth(db: SupabaseClient, days = 14) {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  type Gen = { id: string; slug: string; code: string; listed_at: string | null; vehicles: { model_name: string; model_name_ko: string | null; tier: string; brands: { slug: string; name: string; name_ko: string | null } | null } | null };
  const [gens, cfg, reviews, claims, sources, trims, photos, published, events] = await Promise.all([
    all<Gen>(() => db.from('generations').select('id,slug,code,listed_at,vehicles(model_name,model_name_ko,tier,brands(slug,name,name_ko))')),
    all<{ key: string; value: string }>(() => db.from('app_config').select('key,value')),
    all<{ id: string; generation_id: string | null; status: string; source_id: string }>(() => db.from('reviews').select('id,generation_id,status,source_id')),
    all<{ review_id: string; status: string; claim_type: string }>(() => db.from('claims').select('review_id,status,claim_type')),
    all<{ id: string; publisher: string | null; country_code: string | null; status: string; rights_status: string; metadata: { generation_slug?: string } | null; source_type: string }>(() => db.from('sources').select('id,publisher,country_code,status,rights_status,metadata,source_type').neq('source_type', 'OFFICIAL')),
    all<{ generation_id: string; verified_at: string | null; trim_price_history: { valid_to: string | null }[] }>(() => db.from('trims').select('generation_id,verified_at,trim_price_history(valid_to)').eq('market_code', 'KR').eq('active', true)),
    all<{ generation_id: string; human_checked: boolean }>(() => db.from('vehicle_images').select('generation_id,human_checked')),
    all<{ generation_id: string }>(() => db.from('published_generations' as never).select('generation_id')).catch(() => [] as { generation_id: string }[]),
    all<{ session_id: string; event_name: string; payload: Record<string, unknown> | null }>(() => db.from('analytics_events').select('session_id,event_name,payload').gte('occurred_at', since).limit(50000)),
  ]);

  // SYNTHETIC test data (tests/fixtures rule 7) never counts as product data
  const real = (slug: string, brand?: string | null) => !slug.startsWith('syn-') && !String(brand ?? '').startsWith('SYNTHETIC');
  const gensReal = gens.filter((g) => real(g.slug, g.vehicles?.brands?.name));
  const eventsReal = events.filter((e) => !String(e.payload?.generation ?? e.payload?.a ?? '').startsWith('syn-'));
  // track G · G3-2: every event name with its count and sessions in the window (names and counts only, no targets);
  // SOURCE_CLICK / OUTBOUND_CLICK split by payload.kind (e.g. VIDEO_TIMESTAMP, TEST_DRIVE)
  const event_counts = EVENT_NAME.map((n) => {
    const rows = eventsReal.filter((e) => e.event_name === n);
    const kinds = new Map<string, number>();
    if (n === 'SOURCE_CLICK' || n === 'OUTBOUND_CLICK') for (const e of rows) { const k = typeof e.payload?.kind === 'string' ? e.payload.kind : '(종류 없음)'; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
    return { name: n, count: rows.length, sessions: new Set(rows.map((e) => e.session_id)).size, kinds: [...kinds.entries()].sort((a, b) => b[1] - a[1]).map(([kind, count]) => ({ kind, count })) };
  });
  const num = (k: string, d: number) => Number(cfg.find((c) => c.key === k)?.value ?? d);
  const MIN_SOURCES = num('MIN_INDEPENDENT_SOURCES', 8), MIN_COUNTRIES = num('MIN_COUNTRIES', 2);
  const name = (g: Gen) => `${g.vehicles?.brands?.name_ko ?? g.vehicles?.brands?.name ?? ''} ${g.vehicles?.model_name_ko ?? g.vehicles?.model_name ?? ''}`.trim();
  const pub = new Set(published.map((p) => p.generation_id));

  // 1) Review intelligence coverage for TIER_A (what blocks check_publish_gate)
  const tierA = gensReal.filter((g) => g.vehicles?.tier === 'TIER_A').map((g) => {
    const revs = reviews.filter((r) => r.generation_id === g.id);
    const srcIds = new Set(revs.map((r) => r.source_id));
    const srcs = sources.filter((s) => srcIds.has(s.id));
    const pending = sources.filter((s) => s.metadata?.generation_slug === g.slug && !srcIds.has(s.id));
    const cl = claims.filter((c) => revs.some((r) => r.id === c.review_id));
    const publishers = new Set(srcs.map((s) => s.publisher).filter(Boolean)).size;
    const countries = new Set(srcs.map((s) => s.country_code).filter(Boolean)).size;
    const mapped = revs.filter((r) => r.status === 'MAPPED').length;
    const approved = cl.filter((c) => c.status === 'APPROVED').length;
    const gaps: string[] = [];
    if (publishers < MIN_SOURCES) gaps.push(`독립 출처 ${publishers}/${MIN_SOURCES}`);
    if (countries < MIN_COUNTRIES) gaps.push(`국가 ${countries}/${MIN_COUNTRIES}`);
    if (revs.length && mapped < revs.length) gaps.push(`매핑 ${mapped}/${revs.length}`);
    if (pending.length) gaps.push(`대기 소스 ${pending.length}(권리 확인·수집 전)`);
    if (cl.length && approved < cl.length) gaps.push(`검수 대기 claim ${cl.length - approved}`);
    return { slug: g.slug, name: name(g), published: pub.has(g.id), publishers, countries, reviews: revs.length, mapped, claims: cl.length, approved, pending: pending.length, gaps };
  });

  // 2) Browse readiness for every generation (what blocks listing / a good card)
  const browse = gensReal.map((g) => {
    const t = trims.filter((x) => x.generation_id === g.id);
    const priced = t.filter((x) => x.verified_at && x.trim_price_history.some((p) => !p.valid_to)).length;
    const p = photos.filter((x) => x.generation_id === g.id);
    const checked = p.filter((x) => x.human_checked).length;
    return { slug: g.slug, name: name(g), tier: g.vehicles?.tier ?? '', listed: !!g.listed_at, trims: t.length, priced, photos: p.length, checked };
  });

  // 3) Demand signals from Discovery events (anonymous; counts only)
  const count = (n: string) => eventsReal.filter((e) => e.event_name === n).length;
  const sessions = (n: string) => new Set(eventsReal.filter((e) => e.event_name === n).map((e) => e.session_id)).size;
  const tally = (n: string, k: string) => {
    const m = new Map<string, number>();
    for (const e of eventsReal) if (e.event_name === n && typeof e.payload?.[k] === 'string') m.set(e.payload[k] as string, (m.get(e.payload[k] as string) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  // cross-shopping: pairs compared in the garage (the demand map for new compare pages and, later, B2B insight)
  const pairs = new Map<string, number>();
  for (const e of eventsReal) if (e.event_name === 'GARAGE_COMPARE_START' && e.payload) {
    const k = [String(e.payload.a), String(e.payload.b)].sort().join(' vs ');
    pairs.set(k, (pairs.get(k) ?? 0) + 1);
  }
  const demand = {
    sessions: new Set(eventsReal.map((e) => e.session_id)).size,
    discover_sessions: sessions('DISCOVER_VIEW'),
    open_rate: sessions('DISCOVER_VIEW') ? +(sessions('VEHICLE_OPEN') / sessions('DISCOVER_VIEW')).toFixed(2) : null,
    save_rate: sessions('VEHICLE_OPEN') ? +(sessions('SAVE') / sessions('VEHICLE_OPEN')).toFixed(2) : null,
    next_car_rate: sessions('VEHICLE_OPEN') ? +(sessions('NEXT_CAR_CLICK') / sessions('VEHICLE_OPEN')).toFixed(2) : null,
    top_opened: tally('VEHICLE_OPEN', 'generation').slice(0, 8),
    top_saved: tally('SAVE', 'generation').slice(0, 8),
    compare_pairs: [...pairs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
    review_clicks: count('CLAIM_CLICK') + count('SOURCE_CLICK'),
  };

  // 3b) Growth funnel (docs/strategy/growth_funnel.md): sessions per stage, test-drive hand-offs, video-evidence clicks,
  //     and the early KPI — compare pairs whose distinct sessions reach the sample floor (recommended 30, not yet decided)
  const PAIR_FLOOR = num('COMPARE_PAIR_MIN_SESSIONS', 30);
  const kind = (e: { payload: Record<string, unknown> | null }) => String(e.payload?.kind ?? '');
  const sessionsWhere = (f: (e: (typeof eventsReal)[number]) => boolean) => new Set(eventsReal.filter(f).map((e) => e.session_id)).size;
  const stages = [
    { stage: '① 구경', sessions: sessions('DISCOVER_VIEW') },
    { stage: '① 차량 열람', sessions: sessions('VEHICLE_OPEN') },
    { stage: '② 저장', sessions: sessions('SAVE') },
    { stage: '② 두 대 비교', sessions: sessions('GARAGE_COMPARE_START') },
    { stage: '③ 공식 시승 링크', sessions: sessionsWhere((e) => e.event_name === 'OUTBOUND_CLICK' && kind(e) === 'TEST_DRIVE') },
  ];
  const pairSessions = new Map<string, Set<string>>();
  for (const e of eventsReal) if (e.event_name === 'GARAGE_COMPARE_START' && e.payload) {
    const k = [String(e.payload.a), String(e.payload.b)].sort().join(' vs ');
    if (!pairSessions.has(k)) pairSessions.set(k, new Set());
    pairSessions.get(k)!.add(e.session_id);
  }
  const testDrive = new Map<string, number>();
  for (const e of eventsReal) if (e.event_name === 'OUTBOUND_CLICK' && kind(e) === 'TEST_DRIVE') testDrive.set(String(e.payload?.brand), (testDrive.get(String(e.payload?.brand)) ?? 0) + 1);
  const funnel = {
    stages: stages.map((s, i) => ({ ...s, from_prev: i && stages[i - 1]!.sessions ? +(s.sessions / stages[i - 1]!.sessions).toFixed(2) : null })),
    test_drive_by_brand: [...testDrive.entries()].sort((a, b) => b[1] - a[1]),
    video_timestamp_clicks: eventsReal.filter((e) => e.event_name === 'SOURCE_CLICK' && kind(e) === 'VIDEO_TIMESTAMP').length,
    pair_floor: PAIR_FLOOR,
    pairs_over_floor: [...pairSessions.values()].filter((s) => s.size >= PAIR_FLOOR).length,
    pairs_total: pairSessions.size,
  };

  // 3c) Interest by brand (docs/strategy/monetization_reverse.md P1): distinct sessions that opened, saved, compared or
  //     went to the official test-drive page for each brand. Anonymous aggregates only — the evidence a later
  //     importer proposal would rest on (outreach waits for traffic, 2026-10-04). Internal screen, never public.
  const brandOf = new Map(gensReal.map((g) => [g.slug, g.vehicles?.brands?.slug ?? '']));
  const brandName = new Map(gensReal.map((g) => [g.vehicles?.brands?.slug ?? '', g.vehicles?.brands?.name_ko ?? g.vehicles?.brands?.name ?? '']));
  const per = new Map<string, { open: Set<string>; save: Set<string>; compare: Set<string>; test_drive: Set<string> }>();
  const slot = (b: string) => { if (!per.has(b)) per.set(b, { open: new Set(), save: new Set(), compare: new Set(), test_drive: new Set() }); return per.get(b)!; };
  for (const e of eventsReal) {
    const gen = (k: string) => brandOf.get(String(e.payload?.[k] ?? '')) || null;
    if (e.event_name === 'VEHICLE_OPEN' && gen('generation')) slot(gen('generation')!).open.add(e.session_id);
    else if (e.event_name === 'SAVE' && gen('generation')) slot(gen('generation')!).save.add(e.session_id);
    else if (e.event_name === 'GARAGE_COMPARE_START') for (const b of new Set([gen('a'), gen('b')])) { if (b) slot(b).compare.add(e.session_id); }
    else if (e.event_name === 'OUTBOUND_CLICK' && kind(e) === 'TEST_DRIVE' && brandName.has(String(e.payload?.brand))) slot(String(e.payload?.brand)).test_drive.add(e.session_id);
  }
  const audience_by_brand = [...per.entries()]
    .map(([slug, v]) => ({ brand: slug, name: brandName.get(slug) || slug, open: v.open.size, save: v.save.size, compare: v.compare.size, test_drive: v.test_drive.size }))
    .sort((a, b) => b.open - a.open || a.brand.localeCompare(b.brand));

  // 4) Next best actions: deterministic ranking (impact × how close to unblock). The coach explains, a person decides.
  type Action = { score: number; who: 'HUMAN' | 'CLAUDE'; what: string; why: string };
  const actions: Action[] = [];
  const demandOf = (slug: string) => (demand.top_opened.find(([s]) => s === slug)?.[1] ?? 0) + 2 * (demand.top_saved.find(([s]) => s === slug)?.[1] ?? 0);
  for (const a of tierA) {
    if (a.published) continue;
    if (a.pending) actions.push({ score: 60 + a.pending + demandOf(a.slug), who: 'HUMAN', what: `${a.name}: 대기 소스 ${a.pending}건 권리 확인 → 수집 → 추출`, why: `리뷰 분석 공개까지 ${a.gaps.join(', ') || '게이트 확인'}` });
    else if (a.publishers < MIN_SOURCES) actions.push({ score: 40 + demandOf(a.slug), who: 'CLAUDE', what: `${a.name}: 리뷰 소스 후보 조사(기사 ≥${MIN_SOURCES}, 국가 ≥${MIN_COUNTRIES}, URL 열람 확인) → sources.csv PR`, why: `독립 출처 ${a.publishers}/${MIN_SOURCES}` });
    if (a.claims && a.approved < a.claims) actions.push({ score: 55 + demandOf(a.slug), who: 'HUMAN', what: `${a.name}: claim 검수 ${a.claims - a.approved}건 (/admin/claims)`, why: '승인된 claim만 합의에 들어갑니다' });
  }
  for (const b of browse) {
    if (!b.listed && b.priced) actions.push({ score: 35 + demandOf(b.slug) + (b.checked ? 5 : 0), who: 'HUMAN', what: `${b.name}: 구경 화면 공개 (/admin/catalog)`, why: `확인된 가격 ${b.priced}행${b.checked ? `, 사진 ${b.checked}장` : ''}` });
    if (b.photos > b.checked) actions.push({ score: 20 + (b.listed ? 10 : 0) + demandOf(b.slug), who: 'HUMAN', what: `${b.name}: 사진 ${b.photos - b.checked}장 출처 확인`, why: '확인된 사진만 공개됩니다(D-83)' });
    if (!b.photos && (b.listed || b.tier === 'TIER_A')) actions.push({ score: 25 + demandOf(b.slug), who: 'CLAUDE', what: `${b.name}: Commons 사진 후보 찾기(명시 라이선스) → vehicle_images.csv PR`, why: '카드·허브에 사진이 없습니다' });
    if (b.trims && !b.priced) actions.push({ score: 15 + demandOf(b.slug), who: 'HUMAN', what: `${b.name}: 가격 공개 여부 결정(D-90) 또는 가격표 대조`, why: `트림 ${b.trims}개, 확인된 가격 0` });
  }
  for (const [pair, n] of demand.compare_pairs) actions.push({ score: 50 + 5 * n, who: 'CLAUDE', what: `비교 수요 ${pair} (${n}회): 두 차종의 리뷰 분석 공백을 우선 채우고 compare 초안 준비`, why: 'Garage에서 실제로 나란히 본 조합' });
  actions.sort((a, b) => b.score - a.score);

  return { generated_at: new Date().toISOString(), window_days: days, gate: { min_sources: MIN_SOURCES, min_countries: MIN_COUNTRIES }, funnel, event_counts, tier_a: tierA, browse_summary: { generations: browse.length, listed: browse.filter((b) => b.listed).length, priced: browse.filter((b) => b.priced).length, with_checked_photos: browse.filter((b) => b.checked).length }, demand, audience_by_brand, next_actions: actions.slice(0, 15) };
}

export type GrowthReport = Awaited<ReturnType<typeof computeGrowth>>;
