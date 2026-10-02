import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Shared FIXTURE builders for the r10 specs. Copies only; data/ and reference/ are never changed.
const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '..', '..');
export const pagePath = path.join(root, 'reference', 'index.html');
export const fixtureFile = (f: string) => path.join(root, 'tests', 'fixtures', f);

export function putBlock(html: string, id: string, json: string) {
  return html.replace(
    new RegExp(String.raw`(<script type="application/json" id="${id}">\r?\n)[\s\S]*?(\r?\n</script>)`),
    (_m, a, b) => a + json + b,
  );
}

// A page + data folder where both consensus_ready cars have human-checked FIXTURE reviews.
// photo: mark the first real photo human_checked in both the page and the data copy.
// pageOnlyPhoto: mark it checked in the page only (data still says false) -> "unchecked photo shown".
// onlyCar (r15): keep the checked rows of one car only -> normal mode (D-75) with the other car still in sample mode.
export function checkedFixture(dir: string, opts: { photo?: boolean; pageOnlyPhoto?: boolean; onlyCar?: string } = {}) {
  const data = path.join(dir, 'data');
  const page = path.join(dir, 'page');
  mkdirSync(data, { recursive: true });
  mkdirSync(page, { recursive: true });
  cpSync(path.join(root, 'data'), data, { recursive: true });
  cpSync(path.join(root, 'reference', 'assets'), path.join(page, 'assets'), { recursive: true });
  let reviews = readFileSync(fixtureFile('reviews-both-cars.fixture.json'), 'utf8').trim();
  if (opts.onlyCar) reviews = JSON.stringify(JSON.parse(reviews).filter((r: { car_slug: string }) => r.car_slug === opts.onlyCar), null, 2);
  writeFileSync(path.join(data, 'reviews.json'), reviews + '\n');
  const images = JSON.parse(readFileSync(path.join(root, 'data', 'images.json'), 'utf8'));
  const pageImages = images.map((r: { human_checked: boolean }, i: number) => ({ ...r, human_checked: i === 0 && !!(opts.photo || opts.pageOnlyPhoto) }));
  if (opts.photo) writeFileSync(path.join(data, 'images.json'), JSON.stringify(pageImages, null, 2));
  let html = readFileSync(pagePath, 'utf8');
  html = putBlock(html, 'reviews-data', reviews);
  html = putBlock(html, 'images-data', JSON.stringify(pageImages, null, 2));
  const out = path.join(page, 'index.html');
  writeFileSync(out, html);
  return { data, page: out };
}
