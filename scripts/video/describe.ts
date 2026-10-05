// D-105 step 4: the video description a person pastes when uploading (carlens never uploads). Lists every source
// link and every photo author/license, says the video was made with AI, and says it carries no advertising.
// Usage: pnpm video:describe <dir containing scenes.json>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SceneFile } from './make-video-scenes';

export function describe(f: SceneFile): string {
  const page = `https://${f.site}/cars/${f.brand}/${f.model}`;
  const title = { price_ladder: '국내 트림별 공식 가격', photo_tour: '사진으로 둘러보기', spec_glance: '국내 공식 제원 한눈에', consensus: '해외·국내 리뷰 합의' }[f.format];
  const sources = [...new Set(f.scenes.flatMap((s) => s.sources))];
  return [
    `${f.name} · ${title}`,
    '',
    `자세한 정보와 근거: ${page}`,
    f.prices ? `가격: ${f.prices.range} (${f.prices.vat_note}, 가격 확인 ${f.prices.verified_at ?? '—'})` : '',
    f.specs?.checked_at.length ? `제원 확인일: ${f.specs.checked_at.join(', ')}` : '',
    '',
    '출처',
    ...sources.map((u) => `- ${u}`),
    '',
    '사진',
    ...f.photos.map((p) => `- ${p.author ?? '작성자 미표기'} · ${p.license_label}${p.changes ? ` · ${p.changes}` : ''} · ${p.source_page_url}${p.license_url ? ` (라이선스: ${p.license_url})` : ''}`),
    '',
    'AI로 제작한 영상입니다. 내용은 carlens에 공개된 공식 가격표·공식 제원·출처를 밝힌 사진과 사람이 승인한 리뷰 분석만으로 만들었습니다.',
    '광고 없음: 이 영상에는 유료 광고·협찬이 포함되어 있지 않습니다.',
    'carlens는 차량 사이에 점수나 순위를 매기지 않습니다.',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.resolve(process.argv[2] ?? '');
  const f = JSON.parse(readFileSync(path.join(dir, 'scenes.json'), 'utf8')) as SceneFile;
  writeFileSync(path.join(dir, 'description.txt'), describe(f) + '\n');
  console.log(path.join(dir, 'description.txt'));
}
