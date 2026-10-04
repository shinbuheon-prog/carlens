// Growth report (AI-native loop, read-only): where the data is thin, what visitors are pulling, what to do next.
// The "coach" (.claude/commands/coach.md) reads this to propose the day's work. It never writes to the DB, never
// approves, lists or publishes anything (CLAUDE.md rules 1·2·7, 00 D-88).
// Usage: node scripts/ops/growth-report.ts [--days 14] [--json] [--allow-remote]
//   local stack by default; a non-local DB needs --allow-remote (reads only, still a person's call).
import { execFileSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const args = process.argv.slice(2);
const days = Number(args[args.indexOf('--days') + 1]) || 14;
const asJson = args.includes('--json');

function connect(): SupabaseClient {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!url || !key) {
    const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
    const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
    url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
  }
  const host = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost'].includes(host) && !args.includes('--allow-remote')) throw new Error(`refusing to read ${host} without --allow-remote`);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function all<T>(q: () => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q();
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

const db = connect();
const since = new Date(Date.now() - days * 86400_000).toISOString();

type Gen = { id: string; slug: string; code: string; listed_at: string | null; vehicles: { model_name: string; model_name_ko: string | null; tier: string; brands: { name: string; name_ko: string | null } | null } | null };
const [gens, cfg, reviews, claims, sources, trims, photos, published, events] = await Promise.all([
  all<Gen>(() => db.from('generations').select('id,slug,code,listed_at,vehicles(model_name,model_name_ko,tier,brands(name,name_ko))')),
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

const report = { generated_at: new Date().toISOString(), window_days: days, funnel, tier_a: tierA, browse_summary: { generations: browse.length, listed: browse.filter((b) => b.listed).length, priced: browse.filter((b) => b.priced).length, with_checked_photos: browse.filter((b) => b.checked).length }, demand, next_actions: actions.slice(0, 15) };
if (asJson) { console.log(JSON.stringify(report, null, 2)); }
else {
  console.log(`# carlens 성장 리포트 (${report.generated_at.slice(0, 10)}, 최근 ${days}일)\n`);
  console.log('## 리뷰 분석(TIER_A) 커버리지');
  for (const a of tierA) console.log(`- ${a.name} ${a.published ? '✅ 공개' : '⏳'} · 출처 ${a.publishers}/${MIN_SOURCES} · 국가 ${a.countries} · 리뷰 ${a.reviews}(매핑 ${a.mapped}) · claim ${a.approved}/${a.claims}${a.gaps.length ? ` · 막힌 곳: ${a.gaps.join(', ')}` : ''}`);
  const s = report.browse_summary;
  console.log(`\n## 구경 카탈로그\n- 세대 ${s.generations} · 공개 ${s.listed} · 확인된 가격 있음 ${s.priced} · 확인된 사진 있음 ${s.with_checked_photos}`);
  console.log(`\n## 수요 신호\n- 세션 ${demand.sessions} · 구경 세션 ${demand.discover_sessions} · 열람률 ${demand.open_rate ?? '—'} · 저장률 ${demand.save_rate ?? '—'} · 다음 차 클릭률 ${demand.next_car_rate ?? '—'} · 리뷰 근거 클릭 ${demand.review_clicks}`);
  if (demand.top_saved.length) console.log(`- 많이 저장: ${demand.top_saved.map(([k, n]) => `${k}(${n})`).join(', ')}`);
  if (demand.compare_pairs.length) console.log(`- 나란히 본 조합: ${demand.compare_pairs.map(([k, n]) => `${k}(${n})`).join(', ')}`);
  console.log('\n## 성장 퍼널 (세션 기준, 익명)');
  for (const s of funnel.stages) console.log(`- ${s.stage}: ${s.sessions}${s.from_prev !== null ? ` (이전 단계의 ${Math.round(s.from_prev * 100)}%)` : ''}`);
  console.log(`- 시승 링크 브랜드별: ${funnel.test_drive_by_brand.map(([b, n]) => `${b}(${n})`).join(', ') || '—'} · 영상 근거 클릭 ${funnel.video_timestamp_clicks}`);
  console.log(`- 초기 KPI: 표본 하한(${funnel.pair_floor}세션) 넘긴 비교 조합 ${funnel.pairs_over_floor} / 전체 ${funnel.pairs_total}`);
  console.log('\n## 다음 할 일 (점수순, 사람이 결정)');
  report.next_actions.forEach((a, i) => console.log(`${i + 1}. [${a.who}] ${a.what} — ${a.why}`));
}
