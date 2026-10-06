// Offline self-test of the whole pipeline with the SYNTHETIC fixture (no database, no network): compose the four
// formats, render frames, assemble with ffmpeg, write the description, verify. Also checks the exit-2 paths
// (consensus without a published report, photo_tour without photos) and the wording guard.
// Fixture A (syn1): TIER_A with a published report, one NOT_STATED price → all four formats.
// Fixture B (syn2): TIER_B, every price NOT_STATED, 8 trims, 4 photos → the three browse formats (consensus must exit 2).
// Screenshots of three hold frames land in <out>/screens/ for the session report.
// Usage: pnpm video:selftest [--out dist/video/_selftest] [--keep]   (exit 1 on any failure)
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BrowseHub, VehicleImage } from '../../apps/web/src/lib/public/browse';
import { argValue, ROOT } from './make-video-scenes';
import { describe, SOURCE_LABELS, SOURCE_LABELS_BY_FORMAT, SOURCES_HEADING } from './make-description';
import { renderFrames } from './render-frames';
import { composeScenes, FORMATS, licenseLabel, photoCredit, photoSeconds, SceneError, TARGET_SECONDS, totalSeconds, type ConsensusRow, type Format, type Photo } from './scenes';
import { verify } from './verify';

type Fixture = { hub: BrowseHub; images: VehicleImage[]; consensus: ConsensusRow[]; specCheckedAt: string[] };
const HERE = path.dirname(fileURLToPath(import.meta.url));

function syntheticPhotos(images: VehicleImage[], dir: string): Photo[] {
  mkdirSync(path.join(dir, 'photos'), { recursive: true });
  return images.map((p, k) => {
    const file = path.join('photos', `${p.image_id}.jpg`);
    // a flat colour card made by ffmpeg stands in for the photo (nothing downloaded)
    if (!existsSync(path.join(dir, file))) execFileSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=0x${['3b4252', '4c566a', '5e81ac'][k % 3]}:s=1600x1000:d=1`, '-frames:v', '1', path.join(dir, file)]);
    return { id: p.image_id, author: p.author, license: p.license, license_label: licenseLabel(p.license), license_url: p.license_url, source_page_url: p.source_page_url, changes: p.changes, file, credit: photoCredit(p) };
  });
}

async function main() {
  const args = process.argv.slice(2);
  const outRoot = path.resolve(ROOT, argValue(args, '--out') ?? 'dist/video/_selftest');
  const load = (f: string) => JSON.parse(readFileSync(path.join(HERE, 'fixtures', f), 'utf8')) as Fixture;
  const fx = load('synthetic-hub.json');
  const fxB = load('synthetic-hub-b.json');
  const site = 'https://carlens.example.invalid';
  const made: string[] = [];
  const fails: string[] = [];
  const ok = (name: string, cond: boolean, why = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond || !why ? '' : `: ${why}`}`); if (!cond) fails.push(name); };

  // exit-2 paths and the wording guard, before any rendering
  const code = (fn: () => unknown) => { try { fn(); return 0; } catch (e) { return e instanceof SceneError ? e.exitCode : -1; } };
  const photos0 = syntheticPhotos(fx.images, path.join(outRoot, '_guard'));
  ok('consensus without a published report exits 2', code(() => composeScenes({ hub: { ...fx.hub, has_review_intelligence: false }, photos: photos0, format: 'consensus', site, made_at: 'x' })) === 2);
  ok('consensus on TIER_B exits 2', code(() => composeScenes({ hub: { ...fx.hub, tier: 'TIER_B' }, photos: photos0, format: 'consensus', site, made_at: 'x', consensus: fx.consensus })) === 2);
  ok('no checked photo exits 2', code(() => composeScenes({ hub: fx.hub, photos: [], format: 'price_ladder', site, made_at: 'x' })) === 2);
  ok('photo_tour with 2 photos exits 2', code(() => composeScenes({ hub: fx.hub, photos: photos0.slice(0, 2), format: 'photo_tour', site, made_at: 'x' })) === 2);
  ok('no official price exits 2', code(() => composeScenes({ hub: { ...fx.hub, kr_trims: [] }, photos: photos0, format: 'price_ladder', site, made_at: 'x' })) === 2);
  ok('banned trim wording 추천 is refused (exit 1)', code(() => composeScenes({ hub: { ...fx.hub, kr_trims: fx.hub.kr_trims.map((t) => ({ ...t, name: t.name + ' 추천' })) }, photos: photos0, format: 'price_ladder', site, made_at: 'x' })) === 1);
  ok('FIXTURE with "1위" in a trim name is refused (exit 1)', code(() => composeScenes({ hub: { ...fx.hub, kr_trims: fx.hub.kr_trims.map((t, k) => (k ? t : { ...t, name: '국내 판매 1위 ' + t.name })) }, photos: photos0, format: 'price_ladder', site, made_at: 'x' })) === 1);
  ok('FIXTURE with "1위" in a photo credit is refused (exit 1)', code(() => composeScenes({ hub: fx.hub, photos: photos0.map((p, k) => (k ? p : { ...p, credit: p.credit + ' · 1위' })), format: 'photo_tour', site, made_at: 'x' })) === 1);
  ok('fixture B (TIER_B, nothing published): consensus exits 2', code(() => composeScenes({ hub: fxB.hub, photos: syntheticPhotos(fxB.images, path.join(outRoot, '_guard')), format: 'consensus', site, made_at: 'x', consensus: fxB.consensus })) === 2);

  const runs: [Fixture, readonly Format[]][] = [[fx, FORMATS], [fxB, ['price_ladder', 'photo_tour', 'spec_glance']]];
  // real data path: make-video-scenes.ts (CLI) against a mock PostgREST that lists a TIER_A car with 0 published
  // reports (has_review_intelligence=false) → the process must stop after v_browse_hub with exit code 2 and a reason
  {
    const seen: string[] = [];
    const srv = createServer((req, res) => {
      seen.push(req.url ?? '');
      res.setHeader('content-type', 'application/json');
      res.end((req.url ?? '').startsWith('/rest/v1/v_browse_hub') ? JSON.stringify([{ ...fx.hub, has_review_intelligence: false }]) : '[]');
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const port = (srv.address() as AddressInfo).port;
    // async spawn: a sync spawn would block this event loop and the mock server could never answer
    const run = await new Promise<{ status: number | null; stderr: string }>((resolve) => {
      const child = spawn(path.join(ROOT, 'node_modules', '.bin', 'tsx'), [path.join(HERE, 'make-video-scenes.ts'), '--car', `${fx.hub.brand_slug}/${fx.hub.model_slug}`, '--format', 'consensus', '--out', path.join(outRoot, '_realpath')],
        { shell: process.platform === 'win32', env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${port}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'synthetic-anon-key' } });
      let stderr = '';
      child.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
      const timer = setTimeout(() => child.kill(), 60_000);
      child.on('close', (status) => { clearTimeout(timer); resolve({ status, stderr }); });
    });
    srv.close();
    ok('real data path: consensus with 0 published TIER_A reports → process exit code 2', run.status === 2, `status ${run.status}; ${run.stderr.trim()}`);
    ok('real data path: the reason names the missing PUBLISHED TIER_A report', /PUBLISHED TIER_A/.test(run.stderr), run.stderr.trim());
    ok('real data path: stops after v_browse_hub (no photo, image or consensus query)', seen.length === 1 && seen[0]!.startsWith('/rest/v1/v_browse_hub'), seen.join(' '));
    ok('real data path: no scenes.json written', !existsSync(path.join(outRoot, '_realpath', fx.hub.generation_slug, 'consensus', 'scenes.json')));
  }

  for (const [f0, formats] of runs) for (const format of formats) {
    const dir = path.join(outRoot, f0.hub.generation_slug, format);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const photos = syntheticPhotos(f0.images, dir);
    const file = composeScenes({ hub: f0.hub, photos, format, site, made_at: new Date().toISOString(), consensus: f0.consensus, specCheckedAt: f0.specCheckedAt });
    writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify(file, null, 2) + '\n');
    const kinds = file.scenes.map((s) => s.kind).join(' > ');
    console.log(`${f0.hub.generation_slug}/${format}: ${file.scenes.length} scenes · ${totalSeconds(file).toFixed(1)} s · ${kinds}`);
    const want: Record<string, RegExp> = {
      price_ladder: /^title > ladder( > ladder)? > vat > sources > outro$/, photo_tour: /^title( > photo){3,5} > outro$/,
      spec_glance: /^title > specs > sources > outro$/, consensus: /^title > consensus_common > consensus_mixed > link > outro$/,
    };
    const tag = `${f0.hub.generation_slug}/${format}`;
    ok(`${tag}: scene order`, want[format]!.test(kinds), kinds);
    if (format === 'price_ladder') {
      const bars = file.scenes.filter((s) => s.kind === 'ladder').flatMap((s) => s.bars!);
      ok(`${tag}: bars ascending in 백만 원 (${bars.length} trims)`, bars.every((b, k, a) => /백만 원$/.test(b.value) && (k === 0 || a[k - 1]!.frac <= b.frac)));
      ok(`${tag}: VAT 표기 없음 caption when a price is NOT_STATED`, file.scenes.some((s) => s.kind === 'vat' && s.lines.some((l) => l.includes('VAT 표기 없음'))));
      if (f0 === fxB) ok(`${tag}: no "VAT 포함 명시" line when every price is NOT_STATED`, !file.scenes.some((s) => s.kind === 'vat' && s.lines.some((l) => l.includes('VAT 포함이 명시'))));
    }
    if (format === 'spec_glance') ok(`${tag}: 4~6 specs`, (file.scenes[1]!.items?.length ?? 0) >= 4 && (file.scenes[1]!.items?.length ?? 0) <= 6);
    if (format === 'consensus') { const txt = JSON.stringify(file.scenes); ok('consensus: GLOBAL rows only, insufficient and VALUE(가성비) skipped', !txt.includes('적재 공간') && !txt.includes('가성비') && file.consensus?.scope === 'GLOBAL'); }
    ok(`${tag}: total ${totalSeconds(file).toFixed(1)} s inside the ${TARGET_SECONDS[0]}~${TARGET_SECONDS[1]} s target`, totalSeconds(file) >= TARGET_SECONDS[0] && totalSeconds(file) <= TARGET_SECONDS[1]);
    if (format === 'photo_tour') ok(`${tag}: photo hold ${photoSeconds(photos.length)} s per photo (3~6 s, ${photos.length} photos)`, file.scenes.filter((s) => s.kind === 'photo').every((s) => s.duration_s === photoSeconds(photos.length) && s.duration_s >= 3 && s.duration_s <= 6));
    const outro = file.scenes.at(-1)!;
    ok(`${tag}: outro has credits, 출처: carlens, AI 제작`, outro.lines.includes('AI 제작') && outro.lines.some((l) => l.startsWith('출처: carlens')) && file.photos.every((p) => outro.lines.includes(p.credit)));

    const r = await renderFrames(dir);
    ok(`${tag}: frames rendered`, r.frames === file.scenes.length * 9 && existsSync(path.join(dir, 'frames', '01_08.png')), `${r.frames}`);
    const mp4 = path.join(dir, 'video.mp4');
    execFileSync('bash', [path.join(HERE, 'assemble.sh'), dir, mp4, '--burn-subs'], { stdio: 'inherit' });
    const desc = describe(file);
    writeFileSync(path.join(dir, 'description.txt'), desc);
    const section = desc.slice(desc.indexOf(SOURCES_HEADING));
    ok(`${tag}: description "${SOURCES_HEADING}" lists ${SOURCE_LABELS_BY_FORMAT[format].map((k) => SOURCE_LABELS[k]).join('·')}`,
      desc.includes(SOURCES_HEADING) && SOURCE_LABELS_BY_FORMAT[format].every((k) => section.includes(`[${SOURCE_LABELS[k]}]`)) && file.photos.every((p) => section.includes(p.source_page_url))
      && (format !== 'price_ladder' || file.prices!.source_urls.every((u) => section.includes(u))) && (format !== 'spec_glance' || file.specs!.source_urls.every((u) => section.includes(u))) && (format !== 'consensus' || section.includes(`${file.page_url}#review-intelligence`)));
    ok(`${tag}: description has no section the format does not use`, (Object.keys(SOURCE_LABELS) as (keyof typeof SOURCE_LABELS)[]).every((k) => SOURCE_LABELS_BY_FORMAT[format].includes(k) || !section.includes(`[${SOURCE_LABELS[k]}]`)));
    const v = verify(dir, mp4);
    for (const w of v.warn) console.log(`     warn: ${w}`);
    ok(`${tag}: verify`, v.fail.length === 0, v.fail.join('; '));
    made.push(mp4);
  }
  // three hold frames for the report: ladder (B, 8 trims), spec table (A), consensus mixed (A)
  const shots = path.join(outRoot, 'screens');
  mkdirSync(shots, { recursive: true });
  for (const [src, name] of [[path.join(outRoot, 'syn2', 'price_ladder', 'frames', '02_08.png'), 'syn2-price_ladder.png'], [path.join(outRoot, 'syn1', 'spec_glance', 'frames', '02_08.png'), 'syn1-spec_glance.png'], [path.join(outRoot, 'syn1', 'consensus', 'frames', '03_08.png'), 'syn1-consensus.png']] as const) {
    if (existsSync(src)) writeFileSync(path.join(shots, name), readFileSync(src));
  }
  console.log(`screens -> ${shots}`);
  for (const m of made) {
    const probe = execFileSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'csv=p=0', m], { encoding: 'utf8' }).trim().split(/\s+/);
    console.log(`made ${path.relative(ROOT, m)} · ${probe[0]} · ${Number(probe[1]).toFixed(1)} s`);
  }
  // narration input: a silent synthetic track must mux without changing the length
  const dir = path.join(outRoot, fx.hub.generation_slug, 'price_ladder');
  const wav = path.join(outRoot, 'silence.wav');
  execFileSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '5', wav]);
  execFileSync('bash', [path.join(HERE, 'assemble.sh'), dir, path.join(dir, 'video-audio.mp4'), '--audio', wav], { stdio: 'inherit' });
  const va = verify(dir, path.join(dir, 'video-audio.mp4'));
  ok('assemble with --audio keeps the scene length', va.fail.length === 0, va.fail.join('; '));
  if (!args.includes('--keep')) rmSync(path.join(outRoot, '_guard'), { recursive: true, force: true });
  console.log(fails.length ? `FAIL ${fails.length}: ${fails.join(', ')}` : `OK all (${outRoot})`);
  process.exitCode = fails.length ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
