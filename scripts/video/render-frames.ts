// D-105 step 2: scenes.json -> 1080×1920 PNG sequence (Playwright, one page, sequential) + subtitles.srt + frames.txt
// (ffmpeg concat list). The only motion is a fade-in at the start of each scene (FADE_FRAMES frames at FPS), then one
// hold frame for the rest of the scene; no other animation (prefers-reduced-motion friendly). Every frame that shows a
// photo carries its author and license. Font: Noto Sans CJK KR (install fonts-noto-cjk; see README).
// Usage: pnpm video:frames <dir containing scenes.json> [--fade-frames 8]
//   Browser: VIDEO_BROWSER_EXECUTABLE=<path> → Playwright's bundled Chromium → Chrome channel (first that launches).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, type Browser } from '@playwright/test';
import type { Scene, SceneFile } from './scenes';

export const W = 1080, H = 1920, FPS = 30, DEFAULT_FADE_FRAMES = 8;
export const FONT = `"Noto Sans CJK KR","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
*{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;background:#0e0f11;color:#f4f4f2;font-family:${FONT};overflow:hidden;position:relative}
.wrap{position:absolute;inset:0}
.brand{position:absolute;left:72px;top:88px;font-size:34px;font-weight:700;letter-spacing:.5px;color:#d9dad6}
.bg{position:absolute;inset:0;background-size:cover;background-position:center;filter:blur(40px) brightness(.35);transform:scale(1.1)}
.photo{position:absolute;left:0;width:${W}px;object-fit:contain}
.photo.title{top:220px;height:720px}.photo.tour{top:260px;height:1300px}.photo.outro{top:220px;height:560px}
.txt{position:absolute;left:72px;right:72px;overflow:hidden}
.txt.title{top:1000px;max-height:640px}.txt.data{top:200px;max-height:1500px}.txt.outro{top:840px;max-height:900px}
h1{font-size:64px;font-weight:700;line-height:1.25;margin-bottom:28px;word-break:keep-all}
.title h1{font-size:76px}
p{font-size:38px;line-height:1.45;color:#e8e8e6;word-break:keep-all;margin-bottom:10px}
p.url{font-size:34px;word-break:break-all;color:#cfd0cc}
.bar{margin:14px 0 22px}.bl{font-size:32px;line-height:1.3;margin-bottom:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bt{display:grid;grid-template-columns:1fr 240px;align-items:center;gap:16px}.bt i{display:block;height:26px;border-radius:13px;background:#d9dad6}.bt span{font-size:34px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.item{display:grid;grid-template-columns:1fr auto;gap:16px;align-items:baseline;padding:18px 0;border-bottom:2px solid #2a2c30}
.item b{font-size:40px;font-weight:700}.item span{font-size:36px;color:#e0e0dc;font-variant-numeric:tabular-nums;text-align:right}
.split{grid-column:1/-1;display:flex;height:18px;border-radius:9px;overflow:hidden;background:#2a2c30}.split i{display:block;height:100%}.split .p{background:#059669}.split .n{background:#e11d48}
.foot{position:absolute;left:72px;right:72px;bottom:64px;font-size:28px;line-height:1.5;color:#d9dad6}
.big{font-size:56px;font-weight:700;line-height:1.3;margin:40px 0}
`;

export function sceneHtml(s: Scene, f: SceneFile, dir: string, opacity: number): string {
  const img = s.photo ? pathToFileURL(path.join(dir, s.photo.file)).href : '';
  const cls = s.kind === 'photo' ? 'tour' : s.kind === 'outro' ? 'outro' : 'title';
  const photoBlock = s.photo ? `<div class="bg" style="background-image:url('${img}')"></div><img class="photo ${cls}" src="${img}" alt="">` : '';
  const lines = s.lines.map((l) => `<p class="${/^https?:\/\/|^[a-z0-9.-]+\.[a-z]{2,}\//.test(l) ? 'url' : ''}">${esc(l)}</p>`).join('');
  const bars = (s.bars ?? []).map((b) => `<div class="bar"><div class="bl">${esc(b.label)}</div><div class="bt"><i style="width:${Math.max(3, b.frac * 100).toFixed(1)}%"></i><span>${esc(b.value)}</span></div></div>`).join('');
  const items = (s.items ?? []).map((it) => {
    const n = (it.pos ?? 0) + (it.neg ?? 0);
    const split = s.kind === 'consensus_mixed' && n ? `<div class="split"><i class="p" style="width:${((it.pos ?? 0) / n) * 100}%"></i><i class="n" style="width:${((it.neg ?? 0) / n) * 100}%"></i></div>` : '';
    return `<div class="item"><b>${esc(it.label)}</b><span>${esc(it.detail)}</span>${split}</div>`;
  }).join('');
  const txtCls = s.kind === 'title' ? 'title' : s.kind === 'outro' ? 'outro' : 'data';
  const body = s.kind === 'photo' ? '' : `<div class="txt ${txtCls}">${s.heading ? `<h1>${esc(s.heading)}</h1>` : ''}${s.kind === 'vat' || s.kind === 'link' ? s.lines.map((l) => `<p class="big ${/^https?:\/\//.test(l) ? 'url' : ''}">${esc(l)}</p>`).join('') : lines}${bars}${items}</div>`;
  const foot = `<div class="foot">${s.photo ? `<div data-credit>${esc(s.photo.credit)}</div>` : ''}<div>출처: carlens · ${esc(f.page_url.replace(/^https?:\/\//, ''))}</div></div>`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="wrap" style="opacity:${opacity.toFixed(3)}">${photoBlock}<div class="brand">carlens</div>${body}${foot}</div></body></html>`;
}

export const srtTime = (t: number) => { const ms = Math.round(t * 1000); const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };

export function srtFor(f: SceneFile): string {
  let t = 0;
  return f.scenes.map((s) => { const cue = `${s.n}\n${srtTime(t)} --> ${srtTime(t + s.duration_s)}\n${s.subtitle}\n`; t += s.duration_s; return cue; }).join('\n');
}

async function launch(): Promise<Browser> {
  const exe = process.env.VIDEO_BROWSER_EXECUTABLE;
  if (exe) return chromium.launch({ headless: true, executablePath: exe });
  try { return await chromium.launch({ headless: true }); } catch (e) {
    try { return await chromium.launch({ headless: true, channel: 'chrome' }); } catch { throw e; }
  }
}

export async function renderFrames(dir: string, fadeFrames = DEFAULT_FADE_FRAMES): Promise<{ frames: number; seconds: number; out: string }> {
  const f = JSON.parse(readFileSync(path.join(dir, 'scenes.json'), 'utf8')) as SceneFile;
  const out = path.join(dir, 'frames');
  mkdirSync(out, { recursive: true });
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const concat: string[] = [];
  let t = 0;
  try {
    for (const s of f.scenes) {
      const id = String(s.n).padStart(2, '0');
      const hold = Math.max(0.5, s.duration_s - fadeFrames / FPS);
      for (let k = 0; k <= fadeFrames; k++) {
        const html = path.join(out, `${id}.html`);
        writeFileSync(html, sceneHtml(s, f, dir, k / fadeFrames));
        await page.goto(pathToFileURL(html).href, { waitUntil: 'load' });
        if (s.photo) await page.waitForFunction('Array.from(document.images).every((i) => i.complete)');
        const name = `${id}_${String(k).padStart(2, '0')}.png`;
        await page.screenshot({ path: path.join(out, name), fullPage: false });
        concat.push(`file '${name}'`, `duration ${(k < fadeFrames ? 1 / FPS : hold).toFixed(4)}`);
      }
      t += s.duration_s;
    }
  } finally { await browser.close(); }
  concat.push(concat.at(-2)!); // the concat demuxer ignores the last entry's duration: repeat it; assemble.sh trims with -t
  writeFileSync(path.join(out, 'frames.txt'), concat.join('\n') + '\n');
  writeFileSync(path.join(dir, 'subtitles.srt'), srtFor(f));
  return { frames: f.scenes.length * (fadeFrames + 1), seconds: t, out };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dir = path.resolve(args.find((a) => !a.startsWith('--')) ?? '');
  const k = args.indexOf('--fade-frames');
  const fade = k >= 0 ? Number(args[k + 1]) : DEFAULT_FADE_FRAMES;
  if (!dir || !Number.isInteger(fade) || fade < 1) { console.error('usage: pnpm video:frames <dir with scenes.json> [--fade-frames 8]'); process.exit(1); }
  renderFrames(dir, fade).then((r) => console.log(`${r.frames} frames · ${r.seconds.toFixed(1)} s -> ${r.out} (+ subtitles.srt)`)).catch((e) => { console.error(String(e instanceof Error ? e.message : e)); process.exitCode = 1; });
}
