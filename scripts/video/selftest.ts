// Offline self-test of the whole pipeline with the SYNTHETIC fixture (no database, no network): compose the four
// formats, render frames, assemble with ffmpeg, write the description, verify. Also checks the exit-2 paths
// (consensus without a published report, photo_tour without photos) and the wording guard.
// Usage: pnpm video:selftest [--out dist/video/_selftest] [--keep]   (exit 1 on any failure)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BrowseHub, VehicleImage } from '../../apps/web/src/lib/public/browse';
import { argValue, ROOT } from './make-video-scenes';
import { describe } from './make-description';
import { renderFrames } from './render-frames';
import { composeScenes, FORMATS, licenseLabel, photoCredit, SceneError, totalSeconds, type ConsensusRow, type Photo } from './scenes';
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
  const fx = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'synthetic-hub.json'), 'utf8')) as Fixture;
  const site = 'https://carlens.example.invalid';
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
  ok('banned trim wording is refused', code(() => composeScenes({ hub: { ...fx.hub, kr_trims: fx.hub.kr_trims.map((t) => ({ ...t, name: t.name + ' 추천' })) }, photos: photos0, format: 'price_ladder', site, made_at: 'x' })) === 1);

  for (const format of FORMATS) {
    const dir = path.join(outRoot, fx.hub.generation_slug, format);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const photos = syntheticPhotos(fx.images, dir);
    const file = composeScenes({ hub: fx.hub, photos, format, site, made_at: new Date().toISOString(), consensus: fx.consensus, specCheckedAt: fx.specCheckedAt });
    writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify(file, null, 2) + '\n');
    const kinds = file.scenes.map((s) => s.kind).join(' > ');
    console.log(`${format}: ${file.scenes.length} scenes · ${totalSeconds(file).toFixed(1)} s · ${kinds}`);
    const want: Record<string, RegExp> = {
      price_ladder: /^title > ladder( > ladder)? > vat > sources > outro$/, photo_tour: /^title( > photo){3,5} > outro$/,
      spec_glance: /^title > specs > sources > outro$/, consensus: /^title > consensus_common > consensus_mixed > link > outro$/,
    };
    ok(`${format}: scene order`, want[format]!.test(kinds), kinds);
    if (format === 'price_ladder') {
      ok('price_ladder: bars ascending in 백만 원', file.scenes[1]!.bars!.every((b, k, a) => /백만 원$/.test(b.value) && (k === 0 || a[k - 1]!.frac <= b.frac)));
      ok('price_ladder: VAT 표기 없음 caption when a price is NOT_STATED', file.scenes.some((s) => s.kind === 'vat' && s.lines.some((l) => l.includes('VAT 표기 없음'))));
    }
    if (format === 'spec_glance') ok('spec_glance: 4~6 specs', (file.scenes[1]!.items?.length ?? 0) >= 4 && (file.scenes[1]!.items?.length ?? 0) <= 6);
    if (format === 'consensus') { const txt = JSON.stringify(file.scenes); ok('consensus: GLOBAL rows only, insufficient and VALUE(가성비) skipped', !txt.includes('적재 공간') && !txt.includes('가성비') && file.consensus?.scope === 'GLOBAL'); }
    const outro = file.scenes.at(-1)!;
    ok(`${format}: outro has credits, 출처: carlens, AI 제작`, outro.lines.includes('AI 제작') && outro.lines.some((l) => l.startsWith('출처: carlens')) && file.photos.every((p) => outro.lines.includes(p.credit)));

    const r = await renderFrames(dir);
    ok(`${format}: frames rendered`, r.frames === file.scenes.length * 9 && existsSync(path.join(dir, 'frames', '01_08.png')), `${r.frames}`);
    const mp4 = path.join(dir, 'video.mp4');
    execFileSync('bash', [path.join(HERE, 'assemble.sh'), dir, mp4, '--burn-subs'], { stdio: 'inherit' });
    writeFileSync(path.join(dir, 'description.txt'), describe(file));
    const v = verify(dir, mp4);
    for (const w of v.warn) console.log(`     warn: ${w}`);
    ok(`${format}: verify`, v.fail.length === 0, v.fail.join('; '));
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
