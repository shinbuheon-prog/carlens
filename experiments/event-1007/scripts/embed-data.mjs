// Copies data/*.json into the <script type="application/json"> blocks of reference/index.html.
// Run after editing data: node scripts/embed-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { videoList } from './lib/videos.mjs';
import { commentList } from './lib/comments.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.join(root, 'reference', 'index.html');
const blocks = { 'cars-data': 'data/cars.json', 'trims-data': 'data/trims_preview.json', 'reviews-data': 'data/reviews.json', 'images-data': 'data/images.json', 'labels-data': 'data/dimension_labels.json', 'edges-data': 'data/discovery_edges.json', 'disclosure-data': 'data/disclosure.json' };
// videos-data is computed (D-55): YouTube rows of data/verified_sources.json only.
// comments-data (D-70~D-72): checked YouTube rows of reviews.json whose source is in verified_sources.json.
const computed = { 'videos-data': JSON.stringify(videoList(root), null, 2), 'comments-data': JSON.stringify(commentList(root), null, 2) };

const before = readFileSync(page, 'utf8');
let html = before;
for (const [id, value] of [...Object.entries(blocks).map(([k, f]) => [k, readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n').trim()]), ...Object.entries(computed)]) {
  if (value.includes('</')) throw new Error(`${id} contains "</"`);
  const re = new RegExp(String.raw`(<script type="application/json" id="${id}">\r?\n)[\s\S]*?(\r?\n</script>)`);
  if (!re.test(html)) throw new Error(`block ${id} not found`);
  html = html.replace(re, (_, a, b) => a + value + b);
}
// Skip the write when nothing changed, so tests reading the page are never handed a half-written file.
if (html !== before) writeFileSync(page, html);
console.log(html !== before ? 'embedded' : 'already up to date:', [...Object.keys(blocks), ...Object.keys(computed)].join(', '));
