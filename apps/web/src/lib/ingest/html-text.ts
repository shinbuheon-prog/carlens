// TEXT_SEGMENTATION (D-30): paragraphs = HTML block elements, numbered from 1.
// Not a general HTML parser: it drops non-content elements, then splits on block boundaries.
const DROP = ['script', 'style', 'noscript', 'template', 'svg', 'nav', 'header', 'footer', 'aside', 'form', 'iframe'];
const BLOCK = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'td', 'th', 'dd', 'dt', 'figcaption', 'div', 'section', 'article', 'br', 'tr', 'ul', 'ol', 'table'];
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export type Extracted = { title: string | null; paragraphs: string[] };

export function htmlToParagraphs(html: string): Extracted {
  let s = html.replace(/<!--[\s\S]*?-->/g, ' ');
  const titleMatch = s.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decode(titleMatch[1]!.replace(/\s+/g, ' ').trim()) || null : null;
  s = s.replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<title[^>]*>[\s\S]*?<\/title>/gi, ' ');
  for (const t of DROP) s = s.replace(new RegExp(`<${t}\\b[\\s\\S]*?<\\/${t}>`, 'gi'), ' ');
  const article = s.match(/<(article|main)\b[\s\S]*<\/\1>/i);
  if (article) s = article[0];
  s = s.replace(new RegExp(`<\\/?(${BLOCK.join('|')})\\b[^>]*>`, 'gi'), '\n\n');
  s = s.replace(/<[^>]+>/g, '');
  const paragraphs = decode(s)
    .split(/\n\s*\n/)
    .map((p) => p.replace(/[ \t\f\v ]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p.length > 0);
  return { title, paragraphs };
}
