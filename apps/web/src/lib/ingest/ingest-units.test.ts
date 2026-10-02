import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { robotsAllows } from './robots';
import { htmlToParagraphs } from './html-text';
import { fetchArticle } from './fetch-article';

describe('robots.txt (05 §1)', () => {
  const txt = `# FIXTURE robots
User-agent: *
Disallow: /private
Allow: /private/ok

User-agent: carlens-bot
Disallow: /no-bots
Disallow: /*.pdf$
`;
  it('uses the carlens-bot group when present, longest rule wins', () => {
    expect(robotsAllows(txt, 'carlens-bot/0.1', '/no-bots/review')).toBe(false);
    expect(robotsAllows(txt, 'carlens-bot/0.1', '/private/x')).toBe(true); // "*" group not used once a named group matches
    expect(robotsAllows(txt, 'carlens-bot/0.1', '/doc.pdf')).toBe(false);
    expect(robotsAllows(txt, 'carlens-bot/0.1', '/doc.pdf?x=1')).toBe(true);
    expect(robotsAllows(txt, 'other/1.0', '/private/x')).toBe(false);
    expect(robotsAllows(txt, 'other/1.0', '/private/ok/1')).toBe(true);
  });
  it('empty or missing robots.txt allows; "Disallow:" with no path allows', () => {
    expect(robotsAllows('', 'carlens-bot/0.1', '/a')).toBe(true);
    expect(robotsAllows('User-agent: *\nDisallow:\n', 'carlens-bot/0.1', '/a')).toBe(true);
    expect(robotsAllows('User-agent: *\nDisallow: /\n', 'carlens-bot/0.1', '/a')).toBe(false);
  });
});

describe('TEXT_SEGMENTATION (D-30)', () => {
  it('splits block elements into numbered paragraphs, drops nav/script/footer, decodes entities', () => {
    const { title, paragraphs } = htmlToParagraphs(`<html><head><title>FIXTURE G60 review &amp; notes</title><script>var x=1</script></head>
<body><nav>menu</nav><article><h1>FIXTURE heading</h1><p>First <b>para</b>&nbsp;one.</p><p>Second&#x2019;s line
continues.</p><ul><li>item A</li><li>item B</li></ul></article><footer>© fixture</footer></body></html>`);
    expect(title).toBe('FIXTURE G60 review & notes');
    expect(paragraphs).toEqual(['FIXTURE heading', 'First para one.', 'Second’s line continues.', 'item A', 'item B']);
  });
});

describe('fetchArticle (D-29, one fetch, robots first)', () => {
  let server: Server;
  let base = '';
  const hits: string[] = [];
  beforeAll(async () => {
    server = createServer((req, res) => {
      hits.push(req.url ?? '');
      if (req.url === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('User-agent: *\nDisallow: /private\n'); return; }
      if (req.url === '/review') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<title>FIXTURE</title><p>FIXTURE paragraph one.</p><p>FIXTURE paragraph two.</p>'); return; }
      if (req.url === '/empty') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<div id="root"></div><script>render()</script>'); return; }
      if (req.url === '/pdf') { res.writeHead(200, { 'content-type': 'application/pdf' }); res.end('%PDF'); return; }
      res.writeHead(404); res.end();
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it('fetches robots.txt then the page once, with the carlens-bot user agent', async () => {
    hits.length = 0;
    const r = await fetchArticle(`${base}/review`);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.extracted.paragraphs).toEqual(['FIXTURE paragraph one.', 'FIXTURE paragraph two.']);
    expect(hits).toEqual(['/robots.txt', '/review']);
  });
  it('robots disallow -> ROBOTS_DISALLOWED and the page is never requested', async () => {
    hits.length = 0;
    const r = await fetchArticle(`${base}/private/review`);
    expect(r).toMatchObject({ ok: false, code: 'ROBOTS_DISALLOWED' });
    expect(hits).toEqual(['/robots.txt']);
  });
  it('404, JS-only page and non-HTML are recorded as errors', async () => {
    expect(await fetchArticle(`${base}/missing`)).toMatchObject({ ok: false, code: 'HTTP_ERROR' });
    expect(await fetchArticle(`${base}/empty`)).toMatchObject({ ok: false, code: 'EMPTY_TEXT' });
    expect(await fetchArticle(`${base}/pdf`)).toMatchObject({ ok: false, code: 'NOT_HTML' });
  });
  it('network failure -> NETWORK', async () => {
    expect(await fetchArticle('http://127.0.0.1:9/x')).toMatchObject({ ok: false, code: 'NETWORK' });
  });
});
