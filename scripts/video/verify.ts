// D-105 step 5: check a finished video before a person uploads it.
//   ffprobe: 1080×1920, duration = sum of scene durations (±0.5 s), H.264
//   subtitles: SRT cues line up with the scene timeline (start/end per scene)
//   wording: no score / rank / recommendation words in any frame text, subtitle or description
//   attribution: every scene with a photo has the author + license line in its frame HTML; the description lists all photos
// Usage: pnpm video:verify <dir>   (FFPROBE=/path/to/ffprobe to override). Exits 1 on any failure.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BANNED, type SceneFile } from './make-video-scenes';

export function verify(dir: string): string[] {
  const fail: string[] = [];
  const f = JSON.parse(readFileSync(path.join(dir, 'scenes.json'), 'utf8')) as SceneFile;
  const want = f.scenes.reduce((a, s) => a + s.duration_s, 0);
  const probe = JSON.parse(execFileSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,codec_name:format=duration', '-of', 'json', path.join(dir, 'video.mp4')], { encoding: 'utf8' })) as { streams: { width: number; height: number; codec_name: string }[]; format: { duration: string } };
  const v = probe.streams[0]!;
  if (v.width !== 1080 || v.height !== 1920) fail.push(`resolution ${v.width}x${v.height}`);
  if (v.codec_name !== 'h264') fail.push(`codec ${v.codec_name}`);
  const dur = Number(probe.format.duration);
  if (Math.abs(dur - want) > 0.5) fail.push(`duration ${dur.toFixed(2)} s, scenes ${want.toFixed(2)} s`);
  const cues = readFileSync(path.join(dir, 'subtitles.srt'), 'utf8').trim().split(/\r?\n\r?\n/);
  const sec = (x: string) => { const [h, m, s] = x.replace(',', '.').split(':').map(Number); return h! * 3600 + m! * 60 + s!; };
  let t = 0;
  f.scenes.forEach((s, i) => {
    const m = cues[i]?.match(/(\d\d:\d\d:\d\d,\d{3}) --> (\d\d:\d\d:\d\d,\d{3})/);
    if (!m || Math.abs(sec(m[1]!) - t) > 0.05 || Math.abs(sec(m[2]!) - (t + s.duration_s)) > 0.05) fail.push(`subtitle ${s.n} out of sync`);
    t += s.duration_s;
    const html = existsSync(path.join(dir, 'frames', `${String(s.n).padStart(2, '0')}.html`)) ? readFileSync(path.join(dir, 'frames', `${String(s.n).padStart(2, '0')}.html`), 'utf8') : '';
    if (s.photo && !(html.includes('data-credit') && html.includes(s.photo.license_label))) fail.push(`scene ${s.n}: photo credit missing`);
    const text = html.replace(/<[^>]+>/g, ' ') + ' ' + s.subtitle;
    if (BANNED.test(text.replace('점수·순위 없이', ''))) fail.push(`scene ${s.n}: banned wording`);
  });
  const desc = existsSync(path.join(dir, 'description.txt')) ? readFileSync(path.join(dir, 'description.txt'), 'utf8') : '';
  if (!desc.includes('AI로 제작한 영상입니다') || !desc.includes('광고 없음')) fail.push('description: AI / no-ad statement missing');
  for (const p of f.photos) if (!desc.includes(p.source_page_url)) fail.push(`description: photo ${p.id} not credited`);
  if (BANNED.test(desc.replace('점수나 순위를 매기지 않습니다', ''))) fail.push('description: banned wording');
  return fail;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.resolve(process.argv[2] ?? '');
  const r = verify(dir);
  console.log(r.length ? `FAIL ${dir}\n${r.map((x) => `  - ${x}`).join('\n')}` : `OK ${dir}`);
  process.exitCode = r.length ? 1 : 0;
}
