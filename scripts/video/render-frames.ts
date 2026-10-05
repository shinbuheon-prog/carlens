// D-105 step 2: render scenes.json into 1080×1920 PNG frames with Playwright (local Chrome), plus subtitles.srt and an
// ffmpeg concat list. Motion is a plain fade-in at the start of each scene (FADE_FRAMES frames), then one hold frame;
// no other animation. Every frame that shows a photo carries its author and license.
// Usage: pnpm video:frames <dir containing scenes.json>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import type { Scene, SceneFile } from './make-video-scenes';

export const W = 1080, H = 1920, FPS = 30, FADE_FRAMES = 8;
const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function sceneHtml(s: Scene, f: SceneFile, dir: string, opacity: number): string {
  const img = s.photo ? pathToFileURL(path.join(dir, s.photo.file)).href : '';
  const photoBlock = s.photo ? `<div class="bg" style="background-image:url('${img}')"></div><img class="photo" src="${img}" alt="">` : '';
  const bars = (s.bars ?? []).map((b) => `<div class="bar"><span class="bl">${esc(b.label)}</span><span class="bt"><i style="width:${Math.max(4, b.frac * 100).toFixed(1)}%"></i></span><span class="bv">${esc(b.value)}</span></div>`).join('');
  const stack = (s.stack ?? []).map((r) => { const n = r.pos + r.neu + r.neg || 1; return `<div class="stk"><div class="sl">${esc(r.label)} <small>${esc(r.grade)}</small></div><div class="sb"><i class="p" style="width:${(r.pos / n) * 100}%"></i><i class="u" style="width:${(r.neu / n) * 100}%"></i><i class="n" style="width:${(r.neg / n) * 100}%"></i></div><div class="sv">긍정 ${r.pos} · 중립 ${r.neu} · 부정 ${r.neg}</div></div>`; }).join('');
  const lines = s.lines.map((l) => `<p>${esc(l)}</p>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;background:#0e0f11;color:#fff;font-family:"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif;overflow:hidden}
.wrap{position:absolute;inset:0;opacity:${opacity.toFixed(3)}}
.bg{position:absolute;inset:0;background-size:cover;background-position:center;filter:blur(40px) brightness(.4);transform:scale(1.1)}
.photo{position:absolute;top:190px;left:0;width:${W}px;height:660px;object-fit:contain}
.txt{position:absolute;left:72px;right:72px;top:900px;max-height:640px;overflow:hidden}
h1{font-size:${s.kind === 'title' ? 72 : 50}px;font-weight:700;line-height:1.2;margin-bottom:22px}
p{font-size:36px;line-height:1.4;color:#e8e8e6}
.bar{display:grid;grid-template-columns:330px 1fr 230px;align-items:center;gap:16px;margin:6px 0;font-size:28px}
.bl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bt{height:22px;background:#2a2c30;border-radius:11px;overflow:hidden}.bt i{display:block;height:100%;background:#d9dad6}.bv{text-align:right;font-variant-numeric:tabular-nums}
.stk{margin:12px 0}.sl{font-size:36px;font-weight:700}.sl small{font-size:28px;font-weight:400;color:#cfd0cc;margin-left:10px}.sb{display:flex;height:26px;border-radius:13px;overflow:hidden;background:#2a2c30;margin:10px 0}.sb i{display:block;height:100%}.sb .p{background:#059669}.sb .u{background:#a3a3a3}.sb .n{background:#e11d48}.sv{font-size:28px;color:#cfd0cc}
.foot{position:absolute;left:72px;right:72px;bottom:56px;font-size:28px;color:#d9dad6;line-height:1.5}
.brand{position:absolute;left:72px;top:96px;font-size:34px;font-weight:700;letter-spacing:.5px}
.foot{background:linear-gradient(transparent,rgba(0,0,0,.35))}
</style></head><body><div class="wrap">${photoBlock}<div class="brand">carlens</div>
<div class="txt">${s.heading ? `<h1>${esc(s.heading)}</h1>` : ''}${lines}${bars}${stack}</div>
<div class="foot">${s.photo ? `<div data-credit>${esc(s.photo.credit)}</div>` : ''}<div>출처: ${esc(f.site)}/cars/${esc(f.brand)}/${esc(f.model)}</div></div>
</div></body></html>`;
}

const srtTime = (t: number) => { const ms = Math.round(t * 1000); const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };

export async function renderFrames(dir: string) {
  const f = JSON.parse(readFileSync(path.join(dir, 'scenes.json'), 'utf8')) as SceneFile;
  const out = path.join(dir, 'frames');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const concat: string[] = [];
  const srt: string[] = [];
  let t = 0;
  for (const s of f.scenes) {
    const id = String(s.n).padStart(2, '0');
    for (let k = 0; k <= FADE_FRAMES; k++) {
      const name = `${id}_${String(k).padStart(2, '0')}.png`;
      const html = path.join(out, `${id}.html`);
      writeFileSync(html, sceneHtml(s, f, dir, k / FADE_FRAMES));
      await page.goto(pathToFileURL(html).href);
      await page.waitForLoadState('load');
      await page.screenshot({ path: path.join(out, name), fullPage: false });
      const dur = k < FADE_FRAMES ? 1 / FPS : Math.max(0.5, s.duration_s - FADE_FRAMES / FPS);
      concat.push(`file '${name}'`, `duration ${dur.toFixed(4)}`);
    }
    srt.push(`${s.n}\n${srtTime(t)} --> ${srtTime(t + s.duration_s)}\n${s.subtitle}\n`);
    t += s.duration_s;
  }
  concat.push(`file '${concat.at(-2)!.slice(6, -1)}'`); // ffmpeg concat ignores the last entry's duration: repeat it, assemble.sh trims to the total
  writeFileSync(path.join(out, 'frames.txt'), concat.join('\n') + '\n');
  writeFileSync(path.join(dir, 'subtitles.srt'), srt.join('\n'));
  await browser.close();
  return { frames: f.scenes.length * (FADE_FRAMES + 1), seconds: t };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.resolve(process.argv[2] ?? '');
  renderFrames(dir).then((r) => console.log(`${r.frames} frames · ${r.seconds.toFixed(1)} s -> ${path.join(dir, 'frames')}`)).catch((e) => { console.error(e); process.exitCode = 1; });
}
