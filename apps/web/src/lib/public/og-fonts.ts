// Fonts for next/og share images: Noto Sans KR (SIL OFL) fetched once from Google Fonts and cached in memory.
// null when it cannot be loaded; callers fall back (SVG card) or answer without an image.
type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700 };
let fonts: OgFont[] | null = null;

export async function loadFonts(): Promise<OgFont[] | null> {
  if (fonts) return fonts;
  try {
    // an old user agent makes Google Fonts answer with TTF, which the renderer reads (it does not read WOFF2)
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700', { headers: { 'user-agent': 'Mozilla/4.0' }, signal: AbortSignal.timeout(4000) })).text();
    const urls = [...css.matchAll(/font-weight:\s*(\d+);[\s\S]*?url\((https:[^)]+)\)/g)].map((m) => ({ w: Number(m[1]) as 400 | 700, u: m[2]! }));
    if (!urls.length) return null;
    fonts = await Promise.all(urls.slice(0, 2).map(async ({ w, u }) => ({ name: 'Noto Sans KR', weight: w, data: await (await fetch(u, { signal: AbortSignal.timeout(8000) })).arrayBuffer() })));
    return fonts;
  } catch { return null; }
}
