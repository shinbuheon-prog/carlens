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
import { computeGrowth } from '../../apps/web/src/lib/ops/growth.ts';

const db = connect();
const report = await computeGrowth(db, days);
const { tier_a: tierA, demand, funnel } = report;

if (asJson) { console.log(JSON.stringify(report, null, 2)); }
else {
  console.log(`# carlens 성장 리포트 (${report.generated_at.slice(0, 10)}, 최근 ${days}일)\n`);
  console.log('## 리뷰 분석(TIER_A) 커버리지');
  for (const a of tierA) console.log(`- ${a.name} ${a.published ? '✅ 공개' : '⏳'} · 출처 ${a.publishers}/${report.gate.min_sources} · 국가 ${a.countries} · 리뷰 ${a.reviews}(매핑 ${a.mapped}) · claim ${a.approved}/${a.claims}${a.gaps.length ? ` · 막힌 곳: ${a.gaps.join(', ')}` : ''}`);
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
