// D-105 step 4: the description a person pastes when uploading (carlens never uploads). Template (ticket P3-2 B):
//   <차종명> · <형식 제목>
//   자세한 정보·근거: <carlens page>
//   가격 / 제원 확인일 (when the format carries them)
//   출처 (every official source URL the scenes cite)
//   사진 (author · license · source page, per photo)
//   AI 제작 · 광고 없음 · 점수·순위·추천 없음 statements (fixed sentences, exported for verify.ts)
// Usage: pnpm video:describe <dir containing scenes.json> [--out <file>]   (default <dir>/description.txt)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMAT_TITLE, type SceneFile } from './scenes';

// the AI statement names only the material this format actually uses (a price video used no review analysis)
const MATERIAL: Record<SceneFile['format'], string> = {
  price_ladder: '공식 가격표와 출처를 밝힌 사진',
  photo_tour: '출처를 밝힌 사진',
  spec_glance: '공식 제원과 출처를 밝힌 사진',
  consensus: '사람이 승인한 리뷰 분석과 출처를 밝힌 사진',
};
export const aiStatement = (format: SceneFile['format']) => `AI 제작: 이 영상은 carlens에 공개된 ${MATERIAL[format]}만으로 AI가 만들었습니다.`;
export const NO_AD_STATEMENT = '광고 없음: 유료 광고·협찬·딜러 홍보·연락처 수집이 없습니다.';
export const NO_RANK_STATEMENT = 'carlens는 차량에 점수·순위·추천을 매기지 않습니다.';
export const fixedStatements = (format: SceneFile['format']) => [aiStatement(format), NO_AD_STATEMENT, NO_RANK_STATEMENT];

export function describe(f: SceneFile): string {
  const sources = [...new Set(f.scenes.flatMap((s) => s.sources))];
  const out = [
    `${f.name} · ${FORMAT_TITLE[f.format]}`,
    '',
    `자세한 정보·근거: ${f.page_url}`,
    f.format === 'price_ladder' && f.prices ? `가격: ${f.prices.range} (${f.prices.vat_note}, 가격 확인 ${f.prices.verified_at ?? '미기록'})` : '',
    f.format === 'spec_glance' && f.specs ? `제원 확인일: ${f.specs.checked_at.join(', ') || '미기록'}` : '',
    f.format === 'consensus' && f.consensus ? `리뷰 합의 기준일: ${f.consensus.as_of?.slice(0, 10) ?? '미기록'} (알고리즘 ${f.consensus.algorithm_version ?? '미기록'})` : '',
    '',
    '출처',
    ...sources.map((u) => `- ${u}`),
    '',
    '사진',
    ...f.photos.map((p) => `- ${p.author ?? '작성자 미표기'} · ${p.license_label}${p.changes ? ` · ${p.changes}` : ''} · ${p.source_page_url}${p.license_url ? ` (라이선스: ${p.license_url})` : ''}`),
    '',
    ...fixedStatements(f.format),
  ];
  return out.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dir = path.resolve(args.find((a) => !a.startsWith('--')) ?? '');
  const k = args.indexOf('--out');
  const outFile = k >= 0 && args[k + 1] ? path.resolve(args[k + 1]!) : path.join(dir, 'description.txt');
  if (!dir) { console.error('usage: pnpm video:describe <dir with scenes.json> [--out file]'); process.exit(1); }
  const f = JSON.parse(readFileSync(path.join(dir, 'scenes.json'), 'utf8')) as SceneFile;
  writeFileSync(outFile, describe(f));
  console.log(outFile);
}
