// D-105 step 5: check a finished video before a person uploads it. Exits 1 on any failure.
//   ffprobe: 1080×1920, H.264, duration = sum of scene durations (±0.5 s), 15~60 s (warning outside the 30~45 s target)
//   subtitles: one SRT cue per scene, in sync with the scene timeline, ≤2 lines, no exclamation/appeal
//   wording: no score / rank / recommendation / ad words in any frame text, subtitle or description
//   attribution: every photo frame carries author + license; the outro says "출처: carlens" and "AI 제작";
//                a NOT_STATED price carries "VAT 표기 없음"; the description has an "이 영상의 출처" section with the
//                format's official sources (가격표 / 제원 / 리포트) and every photo, plus the fixed statements
// Usage: pnpm video:verify <dir> [--video <file.mp4>]   (default <dir>/video.mp4; FFPROBE=/path/to/ffprobe)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VAT_NOT_STATED_KO } from '../../apps/web/src/lib/public/browse';
import { fixedStatements, SOURCE_LABELS, SOURCE_LABELS_BY_FORMAT, SOURCES_HEADING } from './make-description';
import { APPEAL, BANNED, BANNED_AD, MAX_SUBTITLE_LINES, TARGET_SECONDS, totalSeconds, type SceneFile } from './scenes';

export type Verdict = { fail: string[]; warn: string[] };
export function verify(dir: string, video = path.join(dir, 'video.mp4')): Verdict {
  const fail: string[] = [];
  const warn: string[] = [];
  const f = JSON.parse(readFileSync(path.join(dir, 'scenes.json'), 'utf8')) as SceneFile;
  const want = totalSeconds(f);
  if (!existsSync(video)) fail.push(`video not found: ${video}`);
  else {
    const probe = JSON.parse(execFileSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,codec_name:format=duration', '-of', 'json', video], { encoding: 'utf8' })) as { streams: { width: number; height: number; codec_name: string }[]; format: { duration: string } };
    const v = probe.streams[0];
    if (!v) fail.push('no video stream');
    else {
      if (v.width !== 1080 || v.height !== 1920) fail.push(`resolution ${v.width}x${v.height}`);
      if (v.codec_name !== 'h264') fail.push(`codec ${v.codec_name}`);
    }
    const dur = Number(probe.format.duration);
    if (Math.abs(dur - want) > 0.5) fail.push(`duration ${dur.toFixed(2)} s, scenes ${want.toFixed(2)} s`);
    if (dur < 15 || dur > 60) fail.push(`duration ${dur.toFixed(1)} s outside 15~60 s`);
    else if (dur < TARGET_SECONDS[0] || dur > TARGET_SECONDS[1]) warn.push(`duration ${dur.toFixed(1)} s outside the ${TARGET_SECONDS[0]}~${TARGET_SECONDS[1]} s target`);
  }
  const srtPath = path.join(dir, 'subtitles.srt');
  const cues = existsSync(srtPath) ? readFileSync(srtPath, 'utf8').trim().split(/\r?\n\r?\n/) : [];
  if (cues.length !== f.scenes.length) fail.push(`subtitles: ${cues.length} cues for ${f.scenes.length} scenes`);
  const sec = (x: string) => { const [h, m, s] = x.replace(',', '.').split(':').map(Number); return h! * 3600 + m! * 60 + s!; };
  let t = 0;
  const outro = f.scenes.at(-1);
  f.scenes.forEach((s, k) => {
    const m = cues[k]?.match(/(\d\d:\d\d:\d\d,\d{3}) --> (\d\d:\d\d:\d\d,\d{3})/);
    if (!m || Math.abs(sec(m[1]!) - t) > 0.05 || Math.abs(sec(m[2]!) - (t + s.duration_s)) > 0.05) fail.push(`subtitle ${s.n} out of sync`);
    t += s.duration_s;
    if (s.subtitle.split('\n').length > MAX_SUBTITLE_LINES) fail.push(`subtitle ${s.n}: more than ${MAX_SUBTITLE_LINES} lines`);
    if (APPEAL.test(s.subtitle)) fail.push(`subtitle ${s.n}: exclamation or appeal`);
    const htmlPath = path.join(dir, 'frames', `${String(s.n).padStart(2, '0')}.html`);
    const html = existsSync(htmlPath) ? readFileSync(htmlPath, 'utf8') : '';
    if (!html) fail.push(`scene ${s.n}: frame html missing (render-frames not run?)`);
    if (s.photo && !(html.includes('data-credit') && html.includes(s.photo.license_label) && html.includes(s.photo.author ?? '작성자 미표기'))) fail.push(`scene ${s.n}: photo credit missing`);
    const text = html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ') + ' ' + s.subtitle;
    if (BANNED.test(text)) fail.push(`scene ${s.n}: banned wording (score/rank/recommendation)`);
    if (BANNED_AD.test(text)) fail.push(`scene ${s.n}: ad / dealer / contact wording`);
  });
  if (!outro || outro.kind !== 'outro') fail.push('last scene is not the outro');
  else {
    if (!outro.lines.some((l) => l.startsWith('출처: carlens'))) fail.push('outro: "출처: carlens" missing');
    if (!outro.lines.includes('AI 제작')) fail.push('outro: "AI 제작" missing');
    for (const p of f.photos) if (!outro.lines.includes(p.credit)) fail.push(`outro: credit for photo ${p.id} missing`);
  }
  if (f.format === 'price_ladder' && f.prices?.vat_statuses.includes('NOT_STATED') && !f.scenes.some((s) => s.kind === 'vat' && s.lines.some((l) => l.includes(VAT_NOT_STATED_KO)))) fail.push(`price_ladder: "${VAT_NOT_STATED_KO}" caption missing`);
  if (f.format === 'price_ladder' && !f.scenes.some((s) => s.kind === 'vat')) fail.push('price_ladder: VAT scene missing');
  if ((f.format === 'price_ladder' || f.format === 'spec_glance') && !f.scenes.some((s) => s.kind === 'sources')) fail.push(`${f.format}: 출처·확인일 scene missing`);
  const descPath = path.join(dir, 'description.txt');
  const desc = existsSync(descPath) ? readFileSync(descPath, 'utf8') : '';
  if (!desc) fail.push('description.txt missing (run make-description)');
  else {
    const fixed = fixedStatements(f.format);
    for (const st of fixed) if (!desc.includes(st)) fail.push(`description: fixed statement missing: ${st.slice(0, 12)}…`);
    // "이 영상의 출처": the section exists and carries, per format, the official price / spec / report sources and every photo
    const at = desc.indexOf(SOURCES_HEADING);
    const section = at < 0 ? '' : desc.slice(at);
    if (at < 0) fail.push(`description: "${SOURCES_HEADING}" section missing`);
    for (const key of SOURCE_LABELS_BY_FORMAT[f.format]) {
      if (!section.includes(`[${SOURCE_LABELS[key]}]`)) fail.push(`description: [${SOURCE_LABELS[key]}] missing under ${SOURCES_HEADING}`);
      const urls = key === 'prices' ? f.prices?.source_urls ?? [] : key === 'specs' ? f.specs?.source_urls ?? [] : key === 'consensus' ? [`${f.page_url}#review-intelligence`] : f.photos.map((p) => p.source_page_url);
      if (!urls.length) fail.push(`description: no ${SOURCE_LABELS[key]} source to list (scenes.json)`);
      for (const u of urls) if (!section.includes(u)) fail.push(`description: ${SOURCE_LABELS[key]} source missing: ${u}`);
    }
    for (const p of f.photos) if (!section.includes(p.source_page_url) || !section.includes(p.license_label)) fail.push(`description: photo ${p.id} not credited under ${SOURCES_HEADING}`);
    const rest = fixed.reduce((d, st) => d.replace(st, ''), desc);
    if (BANNED.test(rest)) fail.push('description: banned wording');
    if (BANNED_AD.test(rest)) fail.push('description: ad / dealer / contact wording');
  }
  return { fail, warn };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dir = path.resolve(args.find((a) => !a.startsWith('--')) ?? '');
  const k = args.indexOf('--video');
  if (!dir) { console.error('usage: pnpm video:verify <dir> [--video file.mp4]'); process.exit(1); }
  const r = verify(dir, k >= 0 && args[k + 1] ? path.resolve(args[k + 1]!) : undefined);
  for (const w of r.warn) console.log(`  warn: ${w}`);
  console.log(r.fail.length ? `FAIL ${dir}\n${r.fail.map((x) => `  - ${x}`).join('\n')}` : `OK ${dir}`);
  process.exitCode = r.fail.length ? 1 : 0;
}
