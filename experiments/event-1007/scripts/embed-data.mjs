// Copies data/*.json into the <script type="application/json"> blocks of reference/index.html.
// Run after editing data: node scripts/embed-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.join(root, 'reference', 'index.html');
const blocks = { 'cars-data': 'data/cars.json', 'trims-data': 'data/trims_preview.json', 'reviews-data': 'data/reviews.json', 'images-data': 'data/images.json', 'labels-data': 'data/dimension_labels.json' };

const before = readFileSync(page, 'utf8');
let html = before;
for (const [id, file] of Object.entries(blocks)) {
  const json = readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n').trim();
  if (json.includes('</')) throw new Error(`${file} contains "</"`);
  const re = new RegExp(String.raw`(<script type="application/json" id="${id}">\r?\n)[\s\S]*?(\r?\n</script>)`);
  if (!re.test(html)) throw new Error(`block ${id} not found`);
  html = html.replace(re, (_, a, b) => a + json + b);
}
// Skip the write when nothing changed, so tests reading the page are never handed a half-written file.
if (html !== before) writeFileSync(page, html);
console.log(html !== before ? 'embedded' : 'already up to date:', Object.keys(blocks).join(', '));
